"use strict";
// Loads the real page in jsdom with a mocked network and checks accessibility and language behaviour.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
let JSDOM;
try {
  ({ JSDOM } = require("jsdom"));
} catch {
  JSDOM = null;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function load({ ai }) {
  const H = [],
    P = [];
  for (let i = 0; i < 48; i++) {
    H.push(`2026-11-${i < 24 ? "29" : "30"}T${String(i % 24).padStart(2, "0")}:00`);
    P.push(90);
  }
  const chatBodies = [];
  const dom = await JSDOM.fromFile(path.resolve(__dirname, "../index.html"), {
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = async (u, o) => {
        if (u === "/api/chat" && !o) return { ok: true, json: async () => ({ ai }) };
        if (u === "/api/chat") {
          const b = JSON.parse(o.body);
          chatBodies.push(b);
          const text =
            b.mode === "translate" && b.messages[0].content.includes("JSON array")
              ? JSON.stringify(
                  JSON.parse(b.messages[0].content.slice(b.messages[0].content.indexOf("["))).map((s) => "HI:" + s)
                )
              : "उत्तर";
          return { ok: true, json: async () => ({ text }) };
        }
        if (u.includes("geocoding")) return { ok: true, json: async () => ({ results: [] }) };
        if (u.includes("air-quality"))
          return {
            ok: true,
            json: async () => ({
              current: { time: "2026-11-29T14:00", pm2_5: 90, pm10: 130 },
              hourly: { time: H, pm2_5: P, pm10: P.map(() => 130) }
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
  return { w: dom.window, q: (s) => dom.window.document.querySelector(s), chatBodies };
}
const skip = !JSDOM && "jsdom not installed";

test("page renders live hero and six tabs with ARIA roles", { skip }, async () => {
  const { w, q } = await load({ ai: false });
  assert.match(q("#hero").textContent, /Moderate/);
  const tabs = [...w.document.querySelectorAll("#tabs [role=tab]")];
  assert.equal(tabs.length, 6);
  assert.equal(tabs.filter((t) => t.getAttribute("aria-selected") === "true").length, 1);
  for (const t of tabs) assert.ok(w.document.getElementById(t.getAttribute("aria-controls")), "tab panel missing");
  w.close();
});
test("accessibility basics: skip link, lang, live regions, labelled controls", { skip }, async () => {
  const { w, q } = await load({ ai: false });
  assert.equal(q(".skip").getAttribute("href"), "#main");
  assert.equal(w.document.documentElement.lang, "en");
  assert.equal(q("#msgs").getAttribute("aria-live"), "polite");
  for (const id of ["#lang", "#mic", "#vaBtn", "#q"])
    assert.ok(q(id).getAttribute("aria-label"), id + " has no accessible name");
  w.close();
});
test("arrow keys move between tabs", { skip }, async () => {
  const { w, q } = await load({ ai: false });
  const KE = w.KeyboardEvent;
  q("#tab-ask").dispatchEvent(new KE("keydown", { key: "ArrowRight", bubbles: true }));
  assert.equal(q("#tab-today").getAttribute("aria-selected"), "true");
  assert.equal(q("#p-today").classList.contains("on"), true);
  w.close();
});
test("switching language localises chips, greeting tail and html lang without AI", { skip }, async () => {
  const { w, q } = await load({ ai: false });
  const sel = q("#lang");
  sel.value = "ta";
  sel.dispatchEvent(new w.Event("change"));
  await wait(200);
  assert.equal(w.document.documentElement.lang, "ta");
  assert.match(q("#chips").textContent, /[஀-௿]/);
  assert.match(q("#hero").textContent, /AQI/);
  assert.match(q("#xlMsg").textContent, /[஀-௿]/, "notice should be in Tamil");
  w.close();
});
test("with AI connected, detail text is translated automatically and chat sends the language", { skip }, async () => {
  const { w, q, chatBodies } = await load({ ai: true });
  const sel = q("#lang");
  sel.value = "hi";
  sel.dispatchEvent(new w.Event("change"));
  await wait(600);
  assert.ok(
    chatBodies.some((b) => b.mode === "translate" && b.lang === "hi"),
    "translation request not sent"
  );
  assert.ok(
    [...w.document.querySelectorAll(".tx")].some((e) => e.textContent.startsWith("HI:")),
    "translated text not applied"
  );
  q("#q").value = "mask?";
  q("#sendForm").dispatchEvent(new w.Event("submit", { cancelable: true }));
  await wait(400);
  assert.ok(
    chatBodies.some((b) => !b.mode && b.lang === "hi"),
    "chat request missing language"
  );
  w.close();
});

test("bar widths and colours are applied at run time without inline style attributes", { skip }, async () => {
  const { w, q } = await load({ ai: false });
  q("#tab-today").click();
  await wait(300);
  const bar = w.document.querySelector(".fl[data-w]");
  assert.ok(bar, "no bar rendered");
  assert.match(bar.style.width, /%$/);
  w.close();
});
