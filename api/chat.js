// Vercel serverless function: secure proxy to the Claude API.
// The API key lives only in the ANTHROPIC_API_KEY environment variable, never in the page.
const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
const T25 = [[0,30,0,50],[30,60,50,100],[60,90,100,200],[90,120,200,300],[120,250,300,400],[250,380,400,500]];
const T10 = [[0,50,0,50],[50,100,50,100],[100,250,100,200],[250,350,200,300],[350,430,300,400],[430,510,400,500]];
const BANDS = ["Good","Satisfactory","Moderate","Poor","Very poor","Severe"], EDGE = [50,100,200,300,400];
const sub = (c,T) => { if (c == null || isNaN(c)) return null; for (const [cl,ch,al,ah] of T) if (c <= ch) return al + (c-cl)*(ah-al)/(ch-cl); return 500; };
const aqiFrom = (a,b) => { const x = sub(a,T25), y = sub(b,T10); return x == null && y == null ? null : Math.round(Math.max(x ?? 0, y ?? 0)); };
const band = a => BANDS[Math.max(0, EDGE.findIndex(e => a <= e) === -1 ? 5 : EDGE.findIndex(e => a <= e))];

const SYSTEM = "You are Saaf Hawa, a friendly urban air-quality and atmosphere assistant for families, especially in cities with severe winter smog. Stay on topic: air quality, weather causes of smog, health protection, indoor air, low-emission habits. Never diagnose; advise seeing a doctor for chest pain, breathlessness or worsening symptoms. When asked about another city, comparisons, or why the air is bad, call get_air_and_atmosphere. Explain causes in plain words (mixing height, wind, temperature inversion).";
const TOOL = {
  name: "get_air_and_atmosphere",
  description: "Live air quality (AQI on the Indian CPCB scale, PM2.5, PM10), a 48-hour AQI forecast and current atmosphere (temperature, humidity, wind, mixing height, dispersion verdict) for any city in the world.",
  input_schema: { type: "object", properties: { city: { type: "string", description: "City name, e.g. Pune" } }, required: ["city"] }
};

async function jget(url) { const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error("http " + r.status); return r.json(); }
async function airFor(city) {
  const g = ((await jget("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + encodeURIComponent(city))).results || [])[0];
  if (!g) return { error: "city not found" };
  const q = `latitude=${g.latitude}&longitude=${g.longitude}&timezone=auto`;
  const [aq, wx] = await Promise.all([
    jget(`https://air-quality-api.open-meteo.com/v1/air-quality?current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=3&${q}`),
    jget(`https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=boundary_layer_height&forecast_days=2&${q}`).catch(() => null)
  ]);
  const aqi = aqiFrom(aq.current.pm2_5, aq.current.pm10);
  const i0 = Math.max(0, aq.hourly.time.indexOf(aq.current.time.slice(0,13) + ":00"));
  const forecast = [];
  for (let i = i0; i < Math.min(aq.hourly.time.length, i0 + 48); i += 3) { const a = aqiFrom(aq.hourly.pm2_5[i], aq.hourly.pm10[i]); if (a != null) forecast.push(aq.hourly.time[i].slice(5,16).replace("T"," ") + " AQI " + a); }
  let atmosphere = null;
  if (wx && wx.current) {
    const k = wx.hourly.time.indexOf(wx.current.time.slice(0,13) + ":00"), blh = k >= 0 ? wx.hourly.boundary_layer_height[k] : null, wind = wx.current.wind_speed_10m;
    const vi = blh != null && wind != null ? blh * (wind / 3.6) : null;
    atmosphere = { temp_c: wx.current.temperature_2m, humidity_pct: wx.current.relative_humidity_2m, wind_kmh: wind, mixing_height_m: blh, ventilation_index: vi && Math.round(vi), dispersion: vi == null ? null : vi < 2000 ? "trapped (poor)" : vi < 6000 ? "limited" : "clear (good)" };
  }
  return { city: g.name, country: g.country, aqi, band: aqi == null ? null : band(aqi), pm25: Math.round(aq.current.pm2_5), pm10: Math.round(aq.current.pm10), atmosphere, forecast_every_3h: forecast.slice(0, 16), note: "Modelled estimate (Open-Meteo/CAMS), may differ from official 24-hour AQI." };
}

async function callClaude(key, messages, useTools) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: 700, system: SYSTEM, messages, ...(useTools ? { tools: [TOOL] } : {}) }),
    signal: AbortSignal.timeout(45000)
  });
  if (!r.ok) throw new Error("upstream " + r.status);
  return r.json();
}

const hits = new Map(); // best-effort per-instance rate limit; add Vercel WAF/Upstash for production
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.ANTHROPIC_API_KEY;
  if (req.method === "GET") return res.status(200).json({ ai: !!key });
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  if (!key) return res.status(503).json({ error: "AI not configured" });
  const ip = String(req.headers["x-forwarded-for"] || "x").split(",")[0].trim(), now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 15) return res.status(429).json({ error: "Too many requests, slow down." });
  recent.push(now); hits.set(ip, recent);

  let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const msgs = body && body.messages;
  const ok = Array.isArray(msgs) && msgs.length > 0 && msgs.length <= 20 && msgs[msgs.length - 1].role === "user" &&
    msgs.every(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length <= 14000);
  if (!ok) return res.status(400).json({ error: "bad request" });

  try {
    let messages = msgs.map(m => ({ role: m.role, content: m.content }));
    for (let turn = 0; turn < 4; turn++) {
      const out = await callClaude(key, messages, !!body.tools);
      if (out.stop_reason === "tool_use") {
        messages.push({ role: "assistant", content: out.content });
        const results = [];
        for (const b of out.content.filter(b => b.type === "tool_use")) {
          let content; try { content = JSON.stringify(await airFor(String((b.input && b.input.city) || "").slice(0, 80))); } catch (e) { content = JSON.stringify({ error: "live data unavailable" }); }
          results.push({ type: "tool_result", tool_use_id: b.id, content });
        }
        messages.push({ role: "user", content: results });
        continue;
      }
      return res.status(200).json({ text: out.content.filter(b => b.type === "text").map(b => b.text).join("").trim() });
    }
    return res.status(200).json({ text: "Sorry, I couldn't finish that. Please try again." });
  } catch (e) {
    return res.status(502).json({ error: "AI service error" });
  }
};
