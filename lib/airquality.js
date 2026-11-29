/* Pure air-quality logic shared by the web page, the API and the tests (no DOM, no network). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AirQ = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* AQI bands (India CPCB). c = chart colour, hc = darker colour that keeps white text at WCAG AA contrast. */
  const BAND_NAMES = ["Good", "Satisfactory", "Moderate", "Poor", "Very poor", "Severe"];
  const BANDS = [
    { max: 50, c: "#2e9e5b", hc: "#1b7a45" },
    { max: 100, c: "#5c9a2b", hc: "#4a7a12" },
    { max: 200, c: "#c28800", hc: "#8a5a00" },
    { max: 300, c: "#e06a1c", hc: "#b84a0c" },
    { max: 400, c: "#d6372c", hc: "#c4302a" },
    { max: 9999, c: "#8e1b3a", hc: "#8e1b3a" }
  ];
  /** @param {number} a AQI value. @returns {number} Index (0-5) of the CPCB band containing it. */
  const bandIdx = (a) => BANDS.findIndex((b) => a <= b.max);

  /* Concentration (ug/m3) -> sub-index breakpoints: [concLow, concHigh, aqiLow, aqiHigh] */
  const T25 = [
    [0, 30, 0, 50],
    [30, 60, 50, 100],
    [60, 90, 100, 200],
    [90, 120, 200, 300],
    [120, 250, 300, 400],
    [250, 380, 400, 500]
  ];
  const T10 = [
    [0, 50, 0, 50],
    [50, 100, 50, 100],
    [100, 250, 100, 200],
    [250, 350, 200, 300],
    [350, 430, 300, 400],
    [430, 510, 400, 500]
  ];

  /** Linear interpolation of one pollutant concentration `c` across breakpoint table `T`; null if no reading. */
  function sub(c, T) {
    if (c == null || isNaN(c)) return null;
    for (const [cl, ch, al, ah] of T) if (c <= ch) return al + ((c - cl) * (ah - al)) / (ch - cl);
    return 500;
  }
  /* AQI = the worse of the PM2.5 and PM10 sub-indices; null when neither is known. */
  /** @param {number} p25 PM2.5 in µg/m³. @param {number} p10 PM10 in µg/m³. @returns {number|null} CPCB AQI: the worse of the two sub-indices. */
  function aqiFrom(p25, p10) {
    const a = sub(p25, T25),
      b = sub(p10, T10);
    if (a == null && b == null) return null;
    return Math.round(Math.max(a == null ? 0 : a, b == null ? 0 : b));
  }
  /* Inverse of the PM2.5 table: estimated PM2.5 for an AQI value. */
  /** Inverse of aqiFrom for PM2.5: the concentration (µg/m³) that corresponds to an AQI value. */
  function pm25(a) {
    a = Math.min(a, 500);
    for (const [cl, ch, al, ah] of T25) if (a <= ah) return cl + ((a - al) * (ch - cl)) / (ah - al);
    return 380;
  }

  /* Exposure model: 24 h average PM2.5 a person breathes, given habits. */
  const CIG = 22; // rule of thumb: ~22 ug/m3 PM2.5 over 24 h is about one cigarette
  const MASK = { none: 1, surg: 0.75, n95: 0.3 };
  /**
   * Estimated PM2.5 a person breathes over a day.
   * @param {number} C Outdoor PM2.5 in µg/m³.
   * @param {{out:number, mask:string, closed:boolean, pur:boolean}} o Hours outdoors, mask type, windows closed, purifier running.
   */
  function exposure(C, o) {
    const inf = o.closed ? 0.5 : 0.8,
      pur = o.pur ? 0.4 : 1;
    return (o.out * C * MASK[o.mask] + (24 - o.out) * C * inf * pur) / 24;
  }
  const CO2 = { car: 0.17, carpool: 0.06, two: 0.04, bus: 0.03, metro: 0.03, walk: 0, wfh: 0 }; // kg CO2 per passenger-km (rough)

  /* Ventilation index = mixing height (m) x wind (m/s). Under 2000 m2/s is poor dispersion. */
  /**
   * Ventilation index = mixing height (m) x wind speed (m/s): how well the atmosphere disperses smoke.
   * @returns {{vi:number|null, verdict:"trapped"|"fair"|"clear"|null}}
   */
  function ventilation(blh, windKmh) {
    if (blh == null || windKmh == null) return { vi: null, verdict: null };
    const vi = blh * (windKmh / 3.6);
    return { vi, verdict: vi < 2000 ? "trapped" : vi < 6000 ? "fair" : "clear" };
  }

  const CITY_STOP = new Set(
    "my,our,the,this,that,today,tomorrow,tonight,now,general,bad,kids,children,child,winter,morning,evening,night,india,home,school,car,a,an,it,me,us,here,there,city,town,area,place,outside,indoors,mask,masks,quality,air,aqi,pollution,smog,weather,good,worse,worst,best".split(
      ","
    )
  );
  const normC = (s) =>
    String(s)
      .toLowerCase()
      .replace(/[^a-zÀ-ɏ ]/g, "")
      .trim();
  /** Pulls likely city names out of a free-text question, e.g. "compare Pune with Mumbai" -> ["Pune", "Mumbai"]. */
  function cityCandidates(q) {
    const out = [],
      add = (c) => {
        c = c.replace(/[.'-]+$/, "").trim();
        if (c.length >= 3 && !CITY_STOP.has(c.toLowerCase()) && !out.some((x) => x.toLowerCase() === c.toLowerCase()))
          out.push(c);
      };
    const re =
      /\b(?:in|of|for|at|near|around|with|and|vs\.?|versus|than|to)\s+([A-Za-zÀ-ɏ][A-Za-zÀ-ɏ.'-]*(?:\s+[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ.'-]*){0,2})/gi;
    let m;
    while ((m = re.exec(q)) && out.length < 3) {
      let w = m[1].split(/\s+/);
      const cut = w.findIndex((x) =>
        /^(today|tomorrow|now|right|please|and|with|vs|versus|than|to|this|is|are|how|what|compared|as|then|currently|bad|good)$/i.test(
          x
        )
      );
      if (cut >= 0) w = w.slice(0, cut);
      add(w.join(" "));
    }
    const m2 = q.match(/\b([A-Za-zÀ-ɏ]{3,}(?:\s+[A-Za-zÀ-ɏ]{3,})?)\s+(?:air|aqi|pollution|smog|weather)\b/i);
    if (m2) {
      const parts = m2[1].split(/\s+/);
      add(parts[parts.length - 1]);
      if (parts.length > 1) add(parts.join(" "));
    }
    return out.slice(0, 3);
  }

  return {
    BAND_NAMES,
    BANDS,
    bandIdx,
    T25,
    T10,
    sub,
    aqiFrom,
    pm25,
    CIG,
    MASK,
    exposure,
    CO2,
    ventilation,
    CITY_STOP,
    normC,
    cityCandidates
  };
});
