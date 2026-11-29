"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hasClaude = typeof claude !== "undefined" && claude && typeof claude.use === "function";

/* ================= shared logic (lib/airquality.js) ================= */
const { BANDS, bandIdx, aqiFrom, pm25, CIG, exposure, CO2, ventilation, normC, cityCandidates } = AirQ;
const ENG_BANDS = AirQ.BAND_NAMES;

let LANG = "en";
const t = (k, v) => {
  const r = TR[k];
  let s = r ? r[LANG] || r.en : k;
  if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]);
  return s;
};
const bandName = (i) => t("b" + i);
function applyStatic() {
  $$("[data-i]").forEach((e) => (e.textContent = t(e.dataset.i)));
  $$("[data-al]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.al)));
  document.documentElement.lang = LANG;
  $$("[data-ph]").forEach((e) => (e.placeholder = t(e.dataset.ph)));
  document.documentElement.lang = LANG;
}

/* ================= state ================= */
const PRESETS = [
  ["Delhi", 28.6139, 77.209, 320],
  ["Lucknow", 26.8467, 80.9462, 280],
  ["Kanpur", 26.4499, 80.3319, 290],
  ["Patna", 25.5941, 85.1376, 270],
  ["Kolkata", 22.5726, 88.3639, 200],
  ["Mumbai", 19.076, 72.8777, 150],
  ["Ahmedabad", 23.0225, 72.5714, 170],
  ["Pune", 18.5204, 73.8567, 130],
  ["Jaipur", 26.9124, 75.7873, 230],
  ["Bengaluru", 12.9716, 77.5946, 90],
  ["Chennai", 13.0827, 80.2707, 100],
  ["Hyderabad", 17.385, 78.4867, 130],
  ["Lahore", 31.5204, 74.3587, 300],
  ["Dhaka", 23.8103, 90.4125, 250]
];
const DEF = {
  city: "Delhi",
  country: "India",
  lat: 28.6139,
  lon: 77.209,
  aqi: 320,
  manual: false,
  kids: false,
  elderly: false,
  resp: false,
  preg: false,
  commute: "two",
  km: 8,
  days: 5,
  out: 2,
  cook: "lpg",
  heat: "layers",
  pur: "no",
  lang: "en"
};
let S = { ...DEF };
const ld = (k, d) => {
  try {
    const j = localStorage.getItem(k);
    return j ? JSON.parse(j) : d;
  } catch (e) {
    return d;
  }
};
const sv = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
};
S = { ...DEF, ...ld("saafsaans", {}) };
LANG = LANGS[S.lang] ? S.lang : "en";
const save = () => {
  S.lang = LANG;
  sv("saafsaans", S);
};
let LIVE = null,
  liveState = "idle"; // idle|loading|ok|fail
let W = { mask: "n95", closed: true, pur: false, out: 1 },
  wInit = false;

function ctx() {
  const sens = S.kids || S.elderly || S.resp || S.preg;
  const bi = bandIdx(S.aqi),
    ei = Math.min(5, bi + (sens ? 1 : 0));
  const C = LIVE && !S.manual && LIVE.pm25 != null ? LIVE.pm25 : pm25(S.aqi);
  return { sens, bi, ei, b: BANDS[bi], C };
}
function planScenario(c) {
  const caps = [99, 99, 3, 1.5, 1, 0.5];
  return {
    out: Math.min(S.out, caps[c.ei]),
    mask: c.ei >= 3 ? "n95" : "none",
    closed: c.ei >= 3,
    pur: S.pur === "yes"
  };
}
const baseScenario = () => ({ out: S.out, mask: "none", closed: false, pur: S.pur === "yes" });
