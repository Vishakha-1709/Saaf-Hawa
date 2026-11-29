"use strict";
/* Hero, form wiring and tabs */
/* ---------- hero / render ---------- */
/**
 * Applies the few values that are only known at run time (bar widths and colours). They are set through the
 * CSS object model instead of inline style attributes, which lets the Content-Security-Policy forbid inline styles.
 */
function applyDynamicStyles() {
  $$("[data-w]").forEach((e) => (e.style.width = e.dataset.w + "%"));
  $$("[data-bg]").forEach((e) => (e.style.background = e.dataset.bg));
  $$("[data-color]").forEach((e) => (e.style.color = e.dataset.color));
}
new MutationObserver(() => document && applyDynamicStyles()).observe(document.body, { childList: true, subtree: true });

function renderHero(c) {
  const h = $("#hero");
  h.style.background = c.b.hc;
  const src = LIVE && !S.manual ? "LIVE" : S.manual ? "MANUAL" : "EST.";
  h.innerHTML = `<div class="big">${S.aqi}</div><div><div class="lab">${esc(bandName(c.bi))}<span class="badge">${src}</span></div><small>AQI · ${esc(S.city)}${S.country ? ", " + esc(S.country) : ""} · PM2.5 ≈ ${Math.round(c.C)} µg/m³${LIVE && !S.manual && LIVE.pm10 != null ? " · PM10 ≈ " + Math.round(LIVE.pm10) : ""}</small></div>`;
  document.documentElement.style.setProperty("--band", c.b.hc);
}
function renderAll() {
  const c = ctx();
  renderHero(c);
  renderToday(c);
  renderIndoor(c);
  renderSwaps(c);
  renderWhatIf(c);
  renderCommunity(c);
  $("#aqiVal").textContent = S.aqi;
  $("#outVal").textContent = S.out + " h";
  renderLive();
  if (typeof setGreeting === "function") setGreeting();
  xlate();
}

/* ---------- form wiring ---------- */
function fillForm() {
  ["aqi", "commute", "km", "days", "out", "cook", "heat", "pur"].forEach((k) => ($("#" + k).value = S[k]));
  ["kids", "elderly", "resp", "preg", "manual"].forEach((k) => ($("#" + k).checked = !!S[k]));
}
function readForm() {
  ["commute", "cook", "heat", "pur"].forEach((k) => (S[k] = $("#" + k).value));
  ["aqi", "km", "days", "out"].forEach((k) => (S[k] = Math.max(0, +$("#" + k).value || 0)));
  ["kids", "elderly", "resp", "preg", "manual"].forEach((k) => (S[k] = $("#" + k).checked));
  S.days = Math.min(7, S.days);
}
$("#profile").addEventListener("input", (e) => {
  if (e.target.id === "cq") return;
  if (e.target.id === "aqi") {
    $("#manual").checked = true;
  }
  readForm();
  save();
  wInit = false;
  renderAll();
});
$("#profile").addEventListener("change", (e) => {
  if (e.target.id === "manual" && !e.target.checked && LIVE) {
    S.aqi = LIVE.aqi;
    $("#aqi").value = S.aqi;
  }
  if (e.target.id === "cq") return;
  readForm();
  save();
  wInit = false;
  renderAll();
});
$("#cityForm").addEventListener("submit", (e) => {
  e.preventDefault();
  searchCity($("#cq").value);
});
async function nameFor(lat, lon) {
  try {
    const j = await jget(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
    );
    return { name: j.city || j.locality || j.principalSubdivision || "My location", country: j.countryName || "" };
  } catch (e) {
    return { name: "My location", country: "" };
  }
}
$("#locBtn").addEventListener("click", () => {
  const box = $("#cres");
  if (!navigator.geolocation) {
    box.innerHTML = `<div class="small">Location isn't available in this browser. Type your city instead.</div>`;
    return;
  }
  box.innerHTML = `<div class="small">Asking your browser for your location… click <b>Allow</b> if it asks.</div>`;
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      const lat = +p.coords.latitude.toFixed(3),
        lon = +p.coords.longitude.toFixed(3),
        n = await nameFor(lat, lon);
      pickCity(n.name, n.country, lat, lon);
      if (p.coords.accuracy > 5000)
        box.innerHTML = `<div class="small">Your device only gave an approximate location (about ${Math.round(p.coords.accuracy / 1000)} km), so it may be a nearby city. If it is wrong, type your city in the box above.</div>`;
    },
    (err) => {
      box.innerHTML =
        err && err.code === 1
          ? `<div class="small">Location is blocked. Click the lock icon left of the address bar, set <b>Location</b> to <b>Allow</b>, reload, and try again. Or type your city above.</div>`
          : `<div class="small">Couldn't get your location (${esc((err && err.message) || "unavailable")}). Type your city above instead.</div>`;
    },
    { timeout: 12000, enableHighAccuracy: true, maximumAge: 60000 }
  );
});

/* ---------- tabs ---------- */
function go(x, focus) {
  $$("#tabs button").forEach((b) => {
    const on = b.dataset.t === x;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", on);
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  $$(".panel").forEach((p) => p.classList.toggle("on", p.id === "p-" + x));
}
$("#tabs").addEventListener("keydown", (e) => {
  const bs = $$("#tabs button"),
    i = bs.findIndex((b) => b.classList.contains("on"));
  let n = -1;
  if (e.key === "ArrowRight") n = (i + 1) % bs.length;
  else if (e.key === "ArrowLeft") n = (i - 1 + bs.length) % bs.length;
  else if (e.key === "Home") n = 0;
  else if (e.key === "End") n = bs.length - 1;
  if (n >= 0) {
    e.preventDefault();
    go(bs[n].dataset.t, true);
  }
});
$("#tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) go(b.dataset.t);
});
document.addEventListener("click", (e) => {
  const a = e.target.closest("[data-go]");
  if (a) {
    e.preventDefault();
    go(a.dataset.go);
  }
});
