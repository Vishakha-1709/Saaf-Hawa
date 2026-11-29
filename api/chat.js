// Vercel serverless function: a small, safe proxy between the web page and an AI provider.
// Works with free providers (Groq, Gemini) or Claude. Keys live only in environment variables.
"use strict";
const AirQ = require("../lib/airquality.js");

const E = process.env;
const LANG_NAMES = { en: "English", hi: "Hindi", mr: "Marathi", bn: "Bengali", ta: "Tamil", te: "Telugu" };
const MODELS = {
  groq: E.GROQ_MODEL || "openai/gpt-oss-120b",
  gemini: E.GEMINI_MODEL || "gemini-flash-latest",
  anthropic: E.ANTHROPIC_MODEL || "claude-haiku-5-5"
};
const LIMITS = {
  messages: 20,
  messageChars: 14000,
  totalChars: 40000,
  perMinute: 15,
  chatTokens: 700,
  translateTokens: 4000
};

const SYSTEM =
  "You are Saaf Hawa, a friendly urban air-quality and atmosphere assistant for families, especially in cities with severe winter smog. " +
  "Stay on topic: air quality, weather causes of smog, health protection, indoor air, low-emission habits. " +
  "Never diagnose; advise seeing a doctor for chest pain, breathlessness or worsening symptoms. " +
  "When asked about another city, comparisons, or why the air is bad, call get_air_and_atmosphere. " +
  "Explain causes in plain words (mixing height, wind, temperature inversion).";
const TRANSLATE_SYSTEM =
  "You are a precise translator for a public-health air-quality app. Follow the user's instructions exactly and output only what they ask for, with no commentary.";
const languageRule = (lang) =>
  lang && lang !== "en" && LANG_NAMES[lang]
    ? ` Always reply ONLY in ${LANG_NAMES[lang]}, written in its own script, even if the user's text or the data is in English. Keep proper nouns, units and abbreviations such as AQI, PM2.5 and N95 as they are.`
    : "";

const TOOL = {
  name: "get_air_and_atmosphere",
  description:
    "Live air quality (AQI on the Indian CPCB scale, PM2.5, PM10), a 48-hour AQI forecast and current atmosphere (temperature, humidity, wind, mixing height, dispersion verdict) for any city in the world.",
  input_schema: {
    type: "object",
    properties: { city: { type: "string", description: "City name, e.g. Pune" } },
    required: ["city"]
  }
};

/* ---------- live data tool ---------- */
async function jget(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("http " + r.status);
  return r.json();
}
async function airFor(city) {
  const g = ((
    await jget(
      "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + encodeURIComponent(city)
    )
  ).results || [])[0];
  if (!g) return { error: "city not found" };
  const q = `latitude=${g.latitude}&longitude=${g.longitude}&timezone=auto`;
  const [aq, wx] = await Promise.all([
    jget(
      `https://air-quality-api.open-meteo.com/v1/air-quality?current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=3&${q}`
    ),
    jget(
      `https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=boundary_layer_height&forecast_days=2&${q}`
    ).catch(() => null)
  ]);
  const aqi = AirQ.aqiFrom(aq.current.pm2_5, aq.current.pm10);
  const i0 = Math.max(0, aq.hourly.time.indexOf(aq.current.time.slice(0, 13) + ":00"));
  const forecast = [];
  for (let i = i0; i < Math.min(aq.hourly.time.length, i0 + 48); i += 3) {
    const a = AirQ.aqiFrom(aq.hourly.pm2_5[i], aq.hourly.pm10[i]);
    if (a != null) forecast.push(aq.hourly.time[i].slice(5, 16).replace("T", " ") + " AQI " + a);
  }
  let atmosphere = null;
  if (wx && wx.current) {
    const k = wx.hourly.time.indexOf(wx.current.time.slice(0, 13) + ":00");
    const blh = k >= 0 ? wx.hourly.boundary_layer_height[k] : null,
      wind = wx.current.wind_speed_10m;
    const v = AirQ.ventilation(blh, wind);
    atmosphere = {
      temp_c: wx.current.temperature_2m,
      humidity_pct: wx.current.relative_humidity_2m,
      wind_kmh: wind,
      mixing_height_m: blh,
      ventilation_index: v.vi && Math.round(v.vi),
      dispersion: v.verdict
    };
  }
  return {
    city: g.name,
    country: g.country,
    aqi,
    band: aqi == null ? null : AirQ.BAND_NAMES[AirQ.bandIdx(aqi)],
    pm25: Math.round(aq.current.pm2_5),
    pm10: Math.round(aq.current.pm10),
    atmosphere,
    forecast_every_3h: forecast.slice(0, 16),
    note: "Modelled estimate (Open-Meteo/CAMS), may differ from official 24-hour AQI."
  };
}
async function runTool(name, args) {
  if (name !== TOOL.name) return { error: "unknown tool" };
  try {
    return await airFor(String((args && args.city) || "").slice(0, 80));
  } catch {
    return { error: "live data unavailable" };
  }
}

/* ---------- providers ---------- */
function providerChain() {
  const want = (E.PROVIDER || "").toLowerCase();
  const all = ["groq", "gemini", "anthropic"].filter((p) => E[p.toUpperCase() + "_API_KEY"]);
  return want && all.includes(want) ? [want, ...all.filter((p) => p !== want)] : all;
}
async function post(url, headers, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000)
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    console.error("upstream", r.status, t.slice(0, 300));
    const err = new Error("upstream " + r.status + ": " + t.slice(0, 220).replace(/\s+/g, " "));
    err.status = r.status;
    throw err;
  }
  return r.json();
}

// Groq (OpenAI-compatible)
async function chatGroq(msgs, o) {
  const messages = [{ role: "system", content: o.system }, ...msgs];
  for (let i = 0; i < 4; i++) {
    const out = await post(
      "https://api.groq.com/openai/v1/chat/completions",
      { authorization: "Bearer " + E.GROQ_API_KEY },
      {
        model: MODELS.groq,
        messages,
        max_tokens: o.maxTokens,
        ...(o.tools
          ? {
              tools: [
                {
                  type: "function",
                  function: { name: TOOL.name, description: TOOL.description, parameters: TOOL.input_schema }
                }
              ],
              tool_choice: "auto"
            }
          : {})
      }
    );
    const m = out.choices[0].message;
    if (m.tool_calls && m.tool_calls.length) {
      messages.push({ role: "assistant", content: m.content || "", tool_calls: m.tool_calls });
      for (const c of m.tool_calls) {
        let args = {};
        try {
          args = JSON.parse(c.function.arguments || "{}");
        } catch {
          /* model sent bad JSON: treat as no arguments */
        }
        messages.push({
          role: "tool",
          tool_call_id: c.id,
          content: JSON.stringify(await runTool(c.function.name, args))
        });
      }
      continue;
    }
    return (m.content || "").trim();
  }
  return "";
}

// Gemini call with retry and automatic fallback to a lighter model when the main one is busy or missing
async function geminiCall(body) {
  const models = [MODELS.gemini, E.GEMINI_FALLBACK_MODEL || "gemini-flash-lite-latest"].filter(
    (m, i, a) => a.indexOf(m) === i
  );
  let last;
  for (const m of models) {
    for (let a = 0; a < 2; a++) {
      try {
        return await post(
          `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
          { "x-goog-api-key": E.GEMINI_API_KEY },
          body
        );
      } catch (e) {
        last = e;
        if (e.status === 404) break; // model name not available: try the next model
        if (![429, 500, 503, 504].includes(e.status)) throw e; // real error (bad key, bad request): stop
        await new Promise((r) => setTimeout(r, 800 * (a + 1))); // busy: wait and retry
      }
    }
  }
  throw last;
}
async function chatGemini(msgs, o) {
  const contents = msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  for (let i = 0; i < 4; i++) {
    const out = await geminiCall({
      systemInstruction: { parts: [{ text: o.system }] },
      contents,
      generationConfig: { maxOutputTokens: Math.max(1500, o.maxTokens) },
      ...(o.tools
        ? {
            tools: [
              {
                functionDeclarations: [
                  { name: TOOL.name, description: TOOL.description, parameters: TOOL.input_schema }
                ]
              }
            ]
          }
        : {})
    });
    const parts =
      (out.candidates && out.candidates[0] && out.candidates[0].content && out.candidates[0].content.parts) || [];
    const calls = parts.filter((p) => p.functionCall);
    if (calls.length) {
      contents.push({ role: "model", parts });
      const resp = [];
      for (const p of calls)
        resp.push({
          functionResponse: {
            name: p.functionCall.name,
            ...(p.functionCall.id ? { id: p.functionCall.id } : {}),
            response: { result: await runTool(p.functionCall.name, p.functionCall.args) }
          }
        });
      contents.push({ role: "user", parts: resp });
      continue;
    }
    return parts
      .filter((p) => p.text && !p.thought)
      .map((p) => p.text)
      .join("")
      .trim();
  }
  return "";
}

// Anthropic Claude
async function chatClaude(msgs, o) {
  const messages = msgs.map((m) => ({ role: m.role, content: m.content }));
  for (let i = 0; i < 4; i++) {
    const out = await post(
      "https://api.anthropic.com/v1/messages",
      { "x-api-key": E.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      {
        model: MODELS.anthropic,
        max_tokens: o.maxTokens,
        system: o.system,
        messages,
        ...(o.tools ? { tools: [TOOL] } : {})
      }
    );
    if (out.stop_reason === "tool_use") {
      messages.push({ role: "assistant", content: out.content });
      const results = [];
      for (const b of out.content.filter((b) => b.type === "tool_use"))
        results.push({
          type: "tool_result",
          tool_use_id: b.id,
          content: JSON.stringify(await runTool(b.name, b.input))
        });
      messages.push({ role: "user", content: results });
      continue;
    }
    return out.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
  }
  return "";
}
const RUN = { groq: chatGroq, gemini: chatGemini, anthropic: chatClaude };

/* ---------- request handling ---------- */
const hits = new Map(); // best-effort per-instance rate limit; use Vercel WAF or Upstash Redis for heavy public traffic
function rateLimited(ip, now) {
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= LIMITS.perMinute) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}
function validMessages(msgs) {
  return (
    Array.isArray(msgs) &&
    msgs.length > 0 &&
    msgs.length <= LIMITS.messages &&
    msgs[msgs.length - 1].role === "user" &&
    msgs.every(
      (m) =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.length <= LIMITS.messageChars
    ) &&
    msgs.reduce((n, m) => n + m.content.length, 0) <= LIMITS.totalChars
  );
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const chain = providerChain();
  if (req.method === "GET")
    return res.status(200).json({
      ai: chain.length > 0,
      provider: chain[0],
      model: chain[0] && MODELS[chain[0]],
      fallbacks: chain.slice(1)
    });
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  if (!chain.length) return res.status(503).json({ error: "AI not configured" });
  if (
    rateLimited(
      String(req.headers["x-forwarded-for"] || "x")
        .split(",")[0]
        .trim(),
      Date.now()
    )
  )
    return res.status(429).json({ error: "Too many requests, slow down." });

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }
  if (!body || !validMessages(body.messages)) return res.status(400).json({ error: "bad request" });

  const translate = body.mode === "translate";
  const opts = translate
    ? { system: TRANSLATE_SYSTEM, maxTokens: LIMITS.translateTokens, tools: false }
    : { system: SYSTEM + languageRule(body.lang), maxTokens: LIMITS.chatTokens, tools: !!body.tools };
  const msgs = body.messages.map((m) => ({ role: m.role, content: m.content }));

  let text = "";
  const failures = [];
  for (const p of chain) {
    try {
      text = await RUN[p](msgs, opts);
      if (text) break;
      failures.push(p + ": empty answer");
    } catch (e) {
      failures.push(p + ": " + String(e.message).slice(0, 180));
      console.error("provider failed, trying next:", p, "-", String(e.message).slice(0, 300));
    }
  }
  if (text) return res.status(200).json({ text });
  // The detail names the provider and the reason; it never contains a key.
  return res
    .status(502)
    .json({ error: "AI service error", detail: failures.join(" | ").slice(0, 500) || "no AI provider answered" });
}

module.exports = handler;
Object.assign(module.exports, {
  providerChain,
  validMessages,
  languageRule,
  airFor,
  LANG_NAMES,
  LIMITS,
  resetRateLimit: () => hits.clear()
});
