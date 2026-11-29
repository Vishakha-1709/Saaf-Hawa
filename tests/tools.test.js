"use strict";
// Exercises the live-data tool and the tool-calling loop of every provider with a mocked network.
const test = require("node:test");
const assert = require("node:assert/strict");

const H = Array.from({ length: 48 }, (_, i) => `2026-11-${i < 24 ? "29" : "30"}T${String(i % 24).padStart(2, "0")}:00`);
function mockWeb(extra) {
  return async (url, opt) => {
    url = String(url);
    if (url.includes("geocoding")) {
      return url.includes("Nowhere")
        ? { ok: true, json: async () => ({}) }
        : {
            ok: true,
            json: async () => ({ results: [{ name: "Pune", country: "India", latitude: 18.5, longitude: 73.8 }] })
          };
    }
    if (url.includes("air-quality"))
      return {
        ok: true,
        json: async () => ({
          current: { time: "2026-11-29T14:00", pm2_5: 90, pm10: 130 },
          hourly: { time: H, pm2_5: H.map(() => 90), pm10: H.map(() => 130) }
        })
      };
    if (url.includes("open-meteo.com/v1/forecast"))
      return {
        ok: true,
        json: async () => ({
          current: { time: "2026-11-29T14:00", temperature_2m: 27, relative_humidity_2m: 40, wind_speed_10m: 8 },
          hourly: { time: H, boundary_layer_height: H.map(() => 900) }
        })
      };
    return extra(url, opt);
  };
}
function load(env) {
  for (const k of ["GROQ_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "PROVIDER"]) delete process.env[k];
  Object.assign(process.env, env);
  delete require.cache[require.resolve("../api/chat.js")];
  const h = require("../api/chat.js");
  h.resetRateLimit();
  return h;
}
const call = (h, body) =>
  new Promise((resolve) => {
    const res = {
      setHeader() {},
      status(c) {
        this.code = c;
        return this;
      },
      json(o) {
        resolve({ code: this.code, body: o });
      }
    };
    h({ method: "POST", body, headers: { "x-forwarded-for": String(Math.random()) } }, res);
  });
const ask = { messages: [{ role: "user", content: "air in Pune?" }], tools: true };

test("airFor returns AQI, band, atmosphere and a forecast", async () => {
  const real = global.fetch;
  global.fetch = mockWeb(() => {
    throw new Error("unexpected");
  });
  try {
    const a = await load({}).airFor("Pune");
    assert.equal(a.city, "Pune");
    assert.equal(a.band, "Moderate");
    assert.equal(a.aqi, 200);
    assert.equal(a.atmosphere.dispersion, "fair");
    assert.ok(a.forecast_every_3h.length > 5);
    assert.deepEqual(await load({}).airFor("Nowhere"), { error: "city not found" });
  } finally {
    global.fetch = real;
  }
});

test("Groq: the model asks for the tool, the server runs it and returns the final text", async () => {
  const real = global.fetch;
  let round = 0,
    toolPayload;
  global.fetch = mockWeb(async (url, opt) => {
    const b = JSON.parse(opt.body);
    if (round++ === 0)
      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: "",
                tool_calls: [{ id: "1", function: { name: "get_air_and_atmosphere", arguments: '{"city":"Pune"}' } }]
              }
            }
          ]
        })
      };
    toolPayload = b.messages.find((m) => m.role === "tool").content;
    return { ok: true, json: async () => ({ choices: [{ message: { content: "Pune is Moderate." } }] }) };
  });
  try {
    const r = await call(load({ GROQ_API_KEY: "k" }), ask);
    assert.equal(r.body.text, "Pune is Moderate.");
    assert.match(toolPayload, /"aqi":200/);
  } finally {
    global.fetch = real;
  }
});

test("Gemini: function call and response round trip", async () => {
  const real = global.fetch;
  let round = 0,
    sentBack;
  global.fetch = mockWeb(async (url, opt) => {
    const b = JSON.parse(opt.body);
    if (round++ === 0)
      return {
        ok: true,
        json: async () => ({
          candidates: [
            { content: { parts: [{ functionCall: { name: "get_air_and_atmosphere", args: { city: "Pune" } } }] } }
          ]
        })
      };
    sentBack = JSON.stringify(b.contents);
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "Pune is Moderate." }] } }] }) };
  });
  try {
    const r = await call(load({ GEMINI_API_KEY: "k" }), ask);
    assert.equal(r.body.text, "Pune is Moderate.");
    assert.match(sentBack, /functionResponse/);
  } finally {
    global.fetch = real;
  }
});

test("Claude: tool_use block is answered with a tool_result", async () => {
  const real = global.fetch;
  let round = 0,
    sentBack;
  global.fetch = mockWeb(async (url, opt) => {
    const b = JSON.parse(opt.body);
    if (round++ === 0)
      return {
        ok: true,
        json: async () => ({
          stop_reason: "tool_use",
          content: [{ type: "tool_use", id: "t1", name: "get_air_and_atmosphere", input: { city: "Pune" } }]
        })
      };
    sentBack = JSON.stringify(b.messages);
    return {
      ok: true,
      json: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "Pune is Moderate." }] })
    };
  });
  try {
    const r = await call(load({ ANTHROPIC_API_KEY: "k" }), ask);
    assert.equal(r.body.text, "Pune is Moderate.");
    assert.match(sentBack, /tool_result/);
  } finally {
    global.fetch = real;
  }
});

test("Gemini retries a busy model, then falls back to the lighter one", async () => {
  const real = global.fetch,
    models = [];
  global.fetch = mockWeb(async (url) => {
    models.push(String(url).match(/models\/([^:]+)/)[1]);
    if (models.length <= 2) return { ok: false, status: 503, text: async () => "high demand" };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }) };
  });
  try {
    const r = await call(load({ GEMINI_API_KEY: "k" }), { messages: [{ role: "user", content: "hi" }] });
    assert.equal(r.body.text, "ok");
    assert.notEqual(models[0], models[2]);
  } finally {
    global.fetch = real;
  }
});
