"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");

const KEYS = ["GROQ_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "PROVIDER"];
function fresh(env) {
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env || {});
  delete require.cache[require.resolve("../api/chat.js")];
  const h = require("../api/chat.js");
  h.resetRateLimit();
  return h;
}
function call(h, method, body, ip) {
  return new Promise((resolve) => {
    const res = {
      code: 200,
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(c) {
        this.code = c;
        return this;
      },
      json(o) {
        resolve({ code: this.code, body: o, headers: this.headers });
      }
    };
    h({ method, body, headers: { "x-forwarded-for": ip || "1.1.1.1" } }, res);
  });
}
const ok = [{ role: "user", content: "hello" }];

test("GET reports whether AI is configured, never the key", async () => {
  let r = await call(fresh(), "GET");
  assert.equal(r.body.ai, false);
  r = await call(fresh({ GROQ_API_KEY: "secret-123" }), "GET");
  assert.equal(r.body.ai, true);
  assert.ok(!JSON.stringify(r.body).includes("secret-123"));
  assert.equal(r.headers["Cache-Control"], "no-store");
});
test("provider order follows keys and PROVIDER override", () => {
  assert.deepEqual(fresh({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b" }).providerChain(), ["groq", "gemini"]);
  assert.deepEqual(fresh({ GROQ_API_KEY: "a", GEMINI_API_KEY: "b", PROVIDER: "gemini" }).providerChain(), [
    "gemini",
    "groq"
  ]);
  assert.deepEqual(fresh().providerChain(), []);
});
test("POST without any key returns 503", async () =>
  assert.equal((await call(fresh(), "POST", { messages: ok })).code, 503));
test("other methods are rejected", async () =>
  assert.equal((await call(fresh({ GROQ_API_KEY: "a" }), "DELETE")).code, 405));
test("bad bodies return 400", async () => {
  const h = fresh({ GROQ_API_KEY: "a" });
  for (const b of [
    null,
    {},
    { messages: [] },
    { messages: [{ role: "system", content: "x" }] },
    { messages: [{ role: "assistant", content: "x" }] },
    { messages: [{ role: "user", content: 5 }] },
    { messages: Array(21).fill(ok[0]) },
    { messages: [{ role: "user", content: "x".repeat(14001) }] },
    {
      messages: Array(6)
        .fill({ role: "user", content: "x".repeat(8000) })
        .map((m, i) => ({ ...m, role: i % 2 ? "assistant" : "user" }))
        .concat([{ role: "user", content: "x" }])
    }
  ])
    assert.equal((await call(h, "POST", b)).code, 400);
});
test("rate limit returns 429 after the per-minute cap", async () => {
  const h = fresh({ GROQ_API_KEY: "a" });
  const realFetch = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "hi" } }] }) });
  try {
    let last;
    for (let i = 0; i < 16; i++) last = await call(h, "POST", { messages: ok }, "9.9.9.9");
    assert.equal(last.code, 429);
  } finally {
    global.fetch = realFetch;
  }
});
test("a failing provider falls through to the next and the 502 detail never leaks keys", async () => {
  const h = fresh({ GROQ_API_KEY: "gsk-SECRET", GEMINI_API_KEY: "AIza-SECRET" });
  const realFetch = global.fetch,
    seen = [];
  global.fetch = async (url, opt) => {
    seen.push(String(url));
    if (String(url).includes("groq")) return { ok: false, status: 401, text: async () => "Invalid API Key" };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "from gemini" }] } }] }) };
  };
  try {
    const r = await call(h, "POST", { messages: ok });
    assert.equal(r.code, 200);
    assert.equal(r.body.text, "from gemini");
    assert.ok(seen[0].includes("groq") && seen[1].includes("generativelanguage"));
    global.fetch = async () => ({ ok: false, status: 401, text: async () => "bad" });
    const bad = await call(h, "POST", { messages: ok }, "2.2.2.2");
    assert.equal(bad.code, 502);
    assert.match(bad.body.detail, /groq/);
    assert.ok(!JSON.stringify(bad.body).includes("SECRET"));
  } finally {
    global.fetch = realFetch;
  }
});
test("language rule is added for non-English chat and omitted for English", () => {
  const h = fresh();
  assert.match(h.languageRule("hi"), /Hindi/);
  assert.match(h.languageRule("te"), /Telugu/);
  assert.equal(h.languageRule("en"), "");
  assert.equal(h.languageRule("xx"), "");
});
test("chat request carries the language rule; translate mode uses the translator prompt", async () => {
  const h = fresh({ GROQ_API_KEY: "a" });
  const realFetch = global.fetch,
    bodies = [];
  global.fetch = async (url, opt) => {
    bodies.push(JSON.parse(opt.body));
    return { ok: true, json: async () => ({ choices: [{ message: { content: "ok" } }] }) };
  };
  try {
    await call(h, "POST", { messages: ok, lang: "mr" }, "3.3.3.3");
    assert.match(bodies[0].messages[0].content, /Marathi/);
    await call(h, "POST", { messages: ok, mode: "translate", lang: "mr" }, "4.4.4.4");
    assert.match(bodies[1].messages[0].content, /translator/);
    assert.ok(bodies[1].max_tokens > bodies[0].max_tokens);
    assert.equal(bodies[1].tools, undefined);
  } finally {
    global.fetch = realFetch;
  }
});
