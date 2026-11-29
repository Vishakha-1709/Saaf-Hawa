"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { server, resolvePublic } = require("../dev-server.js");

let base;
test.before(
  () =>
    new Promise((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        base = "http://127.0.0.1:" + server.address().port;
        resolve();
      });
    })
);
test.after(() => new Promise((resolve) => server.close(resolve)));

const get = (p) =>
  new Promise((resolve, reject) => {
    http
      .get(base + p, (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () =>
          resolve({ code: res.statusCode, type: res.headers["content-type"], body, headers: res.headers })
        );
      })
      .on("error", reject);
  });

test("serves the page, styles and scripts with the right types", async () => {
  const page = await get("/");
  assert.equal(page.code, 200);
  assert.match(page.type, /text\/html/);
  assert.equal(page.headers["x-content-type-options"], "nosniff");
  assert.match((await get("/css/style.css")).type, /text\/css/);
  assert.match((await get("/js/app.js")).type, /javascript/);
  assert.equal((await get("/lib/airquality.js")).code, 200);
});
test("never serves secrets, server code or files outside the public folders", async () => {
  for (const p of [
    "/.env",
    "/api/chat.js",
    "/package.json",
    "/dev-server.js",
    "/../etc/passwd",
    "/%2e%2e/%2e%2e/etc/passwd",
    "/js/../.env"
  ])
    assert.equal((await get(p)).code, 404, p);
});
test("resolvePublic only resolves whitelisted paths", () => {
  assert.ok(resolvePublic("/index.html"));
  assert.ok(resolvePublic("/js/core.js"));
  assert.equal(resolvePublic("/.env"), null);
  assert.equal(resolvePublic("/tests/api.test.js"), null);
});
test("the API route answers through the same server", async () => {
  const r = await get("/api/chat");
  assert.equal(r.code, 200);
  assert.equal(typeof JSON.parse(r.body).ai, "boolean");
});
