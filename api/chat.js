// Vercel serverless function: secure proxy to the Claude API.
// Works with a FREE provider (Groq or Gemini) or Claude. Keys live only in environment variables, never in the page.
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


/* ---------- provider selection: set ONE key ---------- */
const E = process.env;
// Providers that have a key, in order of preference. If one fails or is busy, the next is tried.
function providerChain() {
  const want = (E.PROVIDER || "").toLowerCase();
  const all = ["groq", "gemini", "anthropic"].filter(p => E[p.toUpperCase() + "_API_KEY"]);
  return want && all.includes(want) ? [want, ...all.filter(p => p !== want)] : all;
}
const MODELS = {
  groq: E.GROQ_MODEL || "openai/gpt-oss-120b",
  gemini: E.GEMINI_MODEL || "gemini-flash-latest",
  anthropic: E.ANTHROPIC_MODEL || "claude-haiku-5-5"
};
const runTool = async (name, args) => {
  if (name !== TOOL.name) return { error: "unknown tool" };
  try { return await airFor(String((args && args.city) || "").slice(0, 80)); } catch (e) { return { error: "live data unavailable" }; }
};
async function post(url, headers, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  if (!r.ok) { const t = await r.text().catch(() => ""); console.error("upstream", r.status, t.slice(0, 300)); const err = new Error("upstream " + r.status + ": " + t.slice(0, 220).replace(/\s+/g, " ")); err.status = r.status; throw err; }
  return r.json();
}

// Groq (OpenAI-compatible)
async function chatGroq(msgs, useTools) {
  const messages = [{ role: "system", content: SYSTEM }, ...msgs];
  for (let i = 0; i < 4; i++) {
    const out = await post("https://api.groq.com/openai/v1/chat/completions", { authorization: "Bearer " + E.GROQ_API_KEY }, {
      model: MODELS.groq, messages, max_tokens: 700,
      ...(useTools ? { tools: [{ type: "function", function: { name: TOOL.name, description: TOOL.description, parameters: TOOL.input_schema } }], tool_choice: "auto" } : {})
    });
    const m = out.choices[0].message;
    if (m.tool_calls && m.tool_calls.length) {
      messages.push({ role: "assistant", content: m.content || "", tool_calls: m.tool_calls });
      for (const c of m.tool_calls) {
        let args = {}; try { args = JSON.parse(c.function.arguments || "{}"); } catch {}
        messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(await runTool(c.function.name, args)) });
      }
      continue;
    }
    return (m.content || "").trim();
  }
  return "";
}

// Gemini call with retry + automatic fallback to a lighter model when the main one is busy or missing
async function geminiCall(body) {
  const models = [MODELS.gemini, E.GEMINI_FALLBACK_MODEL || "gemini-flash-lite-latest"].filter((m, i, a) => a.indexOf(m) === i);
  let last;
  for (const m of models) {
    for (let a = 0; a < 2; a++) {
      try { return await post(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { "x-goog-api-key": E.GEMINI_API_KEY }, body); }
      catch (e) {
        last = e;
        if (e.status === 404) break;                                  // model name not available: try the next model
        if (![429, 500, 503, 504].includes(e.status)) throw e;        // real error (bad key, bad request): stop
        await new Promise(r => setTimeout(r, 800 * (a + 1)));         // busy: wait and retry
      }
    }
  }
  throw last;
}

// Google Gemini (generateContent REST)
async function chatGemini(msgs, useTools) {
  const contents = msgs.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  for (let i = 0; i < 4; i++) {
    const out = await geminiCall({
      systemInstruction: { parts: [{ text: SYSTEM }] }, contents, generationConfig: { maxOutputTokens: 1500 },
      ...(useTools ? { tools: [{ functionDeclarations: [{ name: TOOL.name, description: TOOL.description, parameters: TOOL.input_schema }] }] } : {})
    });
    const parts = (out.candidates && out.candidates[0] && out.candidates[0].content && out.candidates[0].content.parts) || [];
    const calls = parts.filter(p => p.functionCall);
    if (calls.length) {
      contents.push({ role: "model", parts });
      const resp = [];
      for (const p of calls) resp.push({ functionResponse: { name: p.functionCall.name, ...(p.functionCall.id ? { id: p.functionCall.id } : {}), response: { result: await runTool(p.functionCall.name, p.functionCall.args) } } });
      contents.push({ role: "user", parts: resp });
      continue;
    }
    return parts.filter(p => p.text && !p.thought).map(p => p.text).join("").trim();
  }
  return "";
}

// Anthropic Claude
async function chatClaude(msgs, useTools) {
  const messages = msgs.map(m => ({ role: m.role, content: m.content }));
  for (let i = 0; i < 4; i++) {
    const out = await post("https://api.anthropic.com/v1/messages", { "x-api-key": E.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      { model: MODELS.anthropic, max_tokens: 700, system: SYSTEM, messages, ...(useTools ? { tools: [TOOL] } : {}) });
    if (out.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: out.content });
      const results = [];
      for (const b of out.content.filter(b => b.type === "tool_use")) results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(await runTool(b.name, b.input)) });
      messages.push({ role: "user", content: results });
      continue;
    }
    return out.content.filter(b => b.type === "text").map(b => b.text).join("").trim();
  }
  return "";
}
const RUN = { groq: chatGroq, gemini: chatGemini, anthropic: chatClaude };

const hits = new Map(); // best-effort per-instance rate limit; add Vercel WAF/Upstash for production
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const chain = providerChain(), provider = chain[0];
  if (req.method === "GET") return res.status(200).json({ ai: !!provider, provider, model: provider && MODELS[provider], fallbacks: chain.slice(1) });
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  if (!provider) return res.status(503).json({ error: "AI not configured" });
  const ip = String(req.headers["x-forwarded-for"] || "x").split(",")[0].trim(), now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 15) return res.status(429).json({ error: "Too many requests, slow down." });
  recent.push(now); hits.set(ip, recent);

  let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const msgs = body && body.messages;
  const ok = Array.isArray(msgs) && msgs.length > 0 && msgs.length <= 20 && msgs[msgs.length - 1].role === "user" &&
    msgs.every(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.length <= 14000);
  if (!ok) return res.status(400).json({ error: "bad request" });
  let text = "", lastErr = null;
  for (const p of chain) {
    try { text = await RUN[p](msgs.map(m => ({ role: m.role, content: m.content })), !!body.tools); if (text) break; }
    catch (e) { lastErr = e; console.error("provider failed, trying next:", p, "-", String(e.message).slice(0, 160)); }
  }
  if (text) return res.status(200).json({ text });
  return res.status(502).json({ error: "AI service error", detail: E.VERCEL ? undefined : String((lastErr && lastErr.message) || "no answer").slice(0, 300) });
};
