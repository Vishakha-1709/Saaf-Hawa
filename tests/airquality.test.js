"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../lib/airquality.js");

test("aqiFrom follows CPCB breakpoints", () => {
  assert.equal(A.aqiFrom(null, null), null);
  assert.equal(A.aqiFrom(0, 0), 0);
  assert.equal(A.aqiFrom(30, 0), 50);
  assert.equal(A.aqiFrom(60, 0), 100);
  assert.equal(A.aqiFrom(250, 0), 400);
  assert.equal(A.aqiFrom(500, 0), 500);
});
test("aqiFrom uses the worse of PM2.5 and PM10", () => {
  assert.equal(A.aqiFrom(10, 430), A.aqiFrom(0, 430));
  assert.ok(A.aqiFrom(10, 430) > A.aqiFrom(10, 50));
});
test("bandIdx maps AQI to six bands", () => {
  assert.equal(A.bandIdx(40), 0);
  assert.equal(A.bandIdx(150), 2);
  assert.equal(A.bandIdx(450), 5);
  assert.equal(A.BAND_NAMES.length, 6);
  assert.equal(A.BANDS.length, 6);
});
test("every band has chart and high-contrast colours", () => {
  for (const b of A.BANDS) {
    assert.match(b.c, /^#[0-9a-f]{6}$/i);
    assert.match(b.hc, /^#[0-9a-f]{6}$/i);
  }
});
test("hero colours give at least 4.5:1 contrast with white text", () => {
  const lum = (h) => {
    const c = [1, 3, 5]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  for (const b of A.BANDS) assert.ok(1.05 / (lum(b.hc) + 0.05) >= 4.5, b.hc + " is too light for white text");
});
test("ventilation verdicts", () => {
  assert.equal(A.ventilation(200, 5).verdict, "trapped");
  assert.equal(A.ventilation(1000, 15).verdict, "fair");
  assert.equal(A.ventilation(2000, 25).verdict, "clear");
  assert.equal(A.ventilation(null, 5).verdict, null);
});
test("exposure drops with a mask, closed windows and a purifier", () => {
  const base = A.exposure(100, { out: 2, mask: "none", closed: false, pur: false });
  const prot = A.exposure(100, { out: 2, mask: "n95", closed: true, pur: true });
  assert.ok(prot < base);
  assert.equal(A.exposure(100, { out: 24, mask: "none", closed: false, pur: false }), 100);
});
test("city names normalise and produce candidates", () => {
  assert.equal(A.normC("  Vadodara! "), "vadodara");
  const c = A.cityCandidates("how is the air in Vadodara today?");
  assert.ok(c.some((x) => /vadodara/i.test(x)));
});
