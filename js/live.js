"use strict";
/* Live air-quality data, city search and presets */
/* ================= live data ================= */
const GEO = "https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=";
const AQURL =
  "https://air-quality-api.open-meteo.com/v1/air-quality?current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=3&timezone=auto";
async function jget(url) {
  const ctl = new AbortController(),
    to = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally {
    clearTimeout(to);
  }
}
const WXURL =
  "https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=boundary_layer_height&forecast_days=2&timezone=auto";
async function loadAir(lat, lon) {
  const [j, wx] = await Promise.all([
    jget(`${AQURL}&latitude=${lat}&longitude=${lon}`),
    jget(`${WXURL}&latitude=${lat}&longitude=${lon}`).catch(() => null)
  ]);
  const ct = j.current.time,
    H = j.hourly;
  let i0 = H.time.indexOf(ct.slice(0, 13) + ":00");
  if (i0 < 0)
    i0 = Math.max(
      0,
      H.time.findIndex((x) => x >= ct)
    );
  const hrs = [];
  for (let i = i0; i < Math.min(H.time.length, i0 + 48); i++) {
    const a = aqiFrom(H.pm2_5[i], H.pm10[i]);
    if (a != null) hrs.push({ t: H.time[i], aqi: a });
  }
  const a = aqiFrom(j.current.pm2_5, j.current.pm10);
  if (a == null) throw new Error("no data");
  const out = { pm25: j.current.pm2_5, pm10: j.current.pm10, aqi: a, time: ct, hrs, wx: null };
  if (wx && wx.current) {
    const k = wx.hourly.time.indexOf(wx.current.time.slice(0, 13) + ":00");
    const blh = k >= 0 ? wx.hourly.boundary_layer_height[k] : null,
      wind = wx.current.wind_speed_10m;
    const vent = ventilation(blh, wind);
    out.wx = {
      temp: wx.current.temperature_2m,
      rh: wx.current.relative_humidity_2m,
      wind,
      blh,
      vi: vent.vi,
      verdict: vent.verdict
    };
  }
  return out;
}
async function fetchLive() {
  if (S.lat == null) return;
  liveState = "loading";
  renderLive();
  try {
    LIVE = await loadAir(S.lat, S.lon);
    liveState = "ok";
    if (!S.manual) {
      S.aqi = LIVE.aqi;
      $("#aqi").value = S.aqi;
    }
  } catch (e) {
    LIVE = null;
    liveState = "fail";
    const p = PRESETS.find((x) => x[0] === S.city);
    if (p && !S.manual) {
      S.aqi = p[3];
      $("#aqi").value = S.aqi;
    }
  }
  save();
  renderLive();
  renderAll();
}
function atmosSentence(w0) {
  const w = w0 || (LIVE && LIVE.wx);
  if (!w || !w.verdict) return "";
  const m = Math.round(w.blh),
    wd = Math.round(w.wind),
    tp = Math.round(w.temp);
  if (w.verdict === "trapped")
    return `Right now the air is not mixing: the mixing layer is only about ${m} m deep and the wind is about ${wd} km/h, at ${tp}°C. Smoke and exhaust stay trapped near the ground, like a lid on a pot, so pollution builds up.`;
  if (w.verdict === "fair")
    return `Mixing is limited: the mixing layer is about ${m} m deep with wind around ${wd} km/h (${tp}°C). Pollution disperses slowly, so local sources still matter.`;
  return `The atmosphere is ventilating well: the mixing layer is about ${m} m deep with wind around ${wd} km/h (${tp}°C). Pollution is being diluted and carried away.`;
}
function renderLive() {
  const el = $("#liveStatus");
  if (liveState === "loading") el.textContent = t("loading");
  else if (liveState === "ok") el.textContent = t("live_ok", { t: LIVE.time.slice(11, 16) });
  else if (liveState === "fail") el.textContent = t("live_fail");
  else el.textContent = "";
  $("#cityNow").innerHTML = `📍 <b>${esc(S.city)}</b>${S.country ? ", " + esc(S.country) : ""}`;
}
async function searchCity(q) {
  const box = $("#cres");
  box.innerHTML = "";
  q = q.trim();
  if (!q) return;
  try {
    const j = await jget(GEO + encodeURIComponent(q));
    const rs = j.results || [];
    if (!rs.length) {
      box.innerHTML = `<div class="small">No match. Try another spelling.</div>`;
    }
    rs.forEach((r) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
      b.onclick = () => pickCity(r.name, r.country || "", r.latitude, r.longitude);
      box.appendChild(b);
    });
  } catch (e) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `Use “${q}” as my city (enter AQI manually)`;
    b.onclick = () => {
      pickCity(q, "", null, null);
      S.manual = true;
      $("#manual").checked = true;
      save();
    };
    box.innerHTML = `<div class="small">City lookup isn't reachable from here.</div>`;
    box.appendChild(b);
  }
}
function pickCity(name, country, lat, lon) {
  S.city = name;
  S.country = country;
  S.lat = lat;
  S.lon = lon;
  LIVE = null;
  $("#cres").innerHTML = "";
  $("#cq").value = "";
  if (lat == null) {
    liveState = "fail";
    save();
    renderLive();
    renderAll();
  } else {
    S.manual = false;
    $("#manual").checked = false;
    fetchLive();
  }
}
function buildPresets() {
  $("#presets").innerHTML = "";
  PRESETS.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = p[0];
    b.onclick = () =>
      pickCity(p[0], p[0] === "Lahore" ? "Pakistan" : p[0] === "Dhaka" ? "Bangladesh" : "India", p[1], p[2]);
    $("#presets").appendChild(b);
  });
}
