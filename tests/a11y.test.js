"use strict";
// Runs the axe-core accessibility engine against the real page (every tab, English and Tamil).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadPage() {
  const H = Array.from(
    { length: 48 },
    (_, i) => `2026-11-${i < 24 ? "29" : "30"}T${String(i % 24).padStart(2, "0")}:00`
  );
  const dom = await JSDOM.fromFile(path.resolve(__dirname, "../index.html"), {
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = async (u) => {
        if (u === "/api/chat") return { ok: true, json: async () => ({ ai: false }) };
        if (u.includes("geocoding")) return { ok: true, json: async () => ({ results: [] }) };
        if (u.includes("air-quality"))
          return {
            ok: true,
            json: async () => ({
              current: { time: "2026-11-29T14:00", pm2_5: 90, pm10: 130 },
              hourly: { time: H, pm2_5: H.map(() => 90), pm10: H.map(() => 130) }
            })
          };
        if (u.includes("open-meteo.com/v1/forecast"))
          return {
            ok: true,
            json: async () => ({
              current: { time: "2026-11-29T14:00", temperature_2m: 27, relative_humidity_2m: 40, wind_speed_10m: 8 },
              hourly: { time: H, boundary_layer_height: H.map(() => 900) }
            })
          };
        throw new Error("blocked");
      };
    }
  });
  await wait(900);
  dom.window.eval(axeSource);
  return dom.window;
}
// jsdom cannot compute colours or layout, so those rules are covered by the contrast test in airquality.test.js
const OPTIONS = { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } };
const summary = (r) =>
  r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`).join(" | ");

for (const tab of ["ask", "today", "indoor", "swaps", "whatif", "community"]) {
  test(`axe finds no violations on the ${tab} tab`, async () => {
    const w = await loadPage();
    try {
      w.document.querySelector(`#tab-${tab}`).click();
      await wait(100);
      const r = await w.axe.run(w.document, OPTIONS);
      assert.equal(summary(r), "");
    } finally {
      w.close();
    }
  });
}
test("axe finds no violations in Tamil", async () => {
  const w = await loadPage();
  try {
    const sel = w.document.querySelector("#lang");
    sel.value = "ta";
    sel.dispatchEvent(new w.Event("change"));
    await wait(200);
    const r = await w.axe.run(w.document, OPTIONS);
    assert.equal(summary(r), "");
  } finally {
    w.close();
  }
});
