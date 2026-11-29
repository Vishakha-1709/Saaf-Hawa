"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { LANGS, TR } = require("../js/i18n.js");

const langs = Object.keys(LANGS);
test("six languages are offered", () => assert.deepEqual(langs, ["en", "hi", "mr", "bn", "ta", "te"]));
test("every key has a non-empty string in every language", () => {
  for (const k of Object.keys(TR))
    for (const l of langs) {
      assert.equal(typeof TR[k][l], "string", `${k}.${l} missing`);
      assert.ok(TR[k][l].trim().length > 0, `${k}.${l} empty`);
    }
});
test("placeholders are identical across languages", () => {
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(TR))
    for (const l of langs) assert.equal(ph(TR[k][l]), ph(TR[k].en), `${k}.${l} placeholders differ`);
});
test("non-English strings are not just the English text (except brand/number-only strings)", () => {
  const same = [];
  for (const k of Object.keys(TR))
    for (const l of langs.slice(1))
      if (TR[k][l] === TR[k].en && /[a-z]{4,}/i.test(TR[k].en.replace(/\{\w+\}|AQI|PM2\.5|PM10|N95|HEPA/g, "")))
        same.push(k + "." + l);
  assert.deepEqual(same, []);
});
test("script check: Hindi/Marathi use Devanagari, Bengali, Tamil, Telugu use their own script", () => {
  const re = { hi: /[ऀ-ॿ]/, mr: /[ऀ-ॿ]/, bn: /[ঀ-৿]/, ta: /[஀-௿]/, te: /[ఀ-౿]/ };
  for (const l of Object.keys(re)) assert.match(TR.sub[l], re[l]);
});
test("the five suggested questions and accessibility labels exist", () => {
  for (const k of ["c1", "c2", "c3", "c4", "c5", "skip", "a_lang", "a_mic", "a_va", "a_tabs", "a_chat", "a_q"])
    assert.ok(TR[k], k);
});
