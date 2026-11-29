"use strict";
/* AI translation of detail text */
/* ---------- AI translation of detail text ---------- */
let sample = null,
  xFailed = false;
const XC = ld("ss_xc", {});
let xBusy = false;
/* Generated forms: give every control an accessible name by linking each bare <label> to the control after it,
   and naming read-only text boxes after the heading that introduces them. */
let uid = 0;
function linkLabels() {
  $$("[data-al]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.al)));
  $$("label:not([for])").forEach((l) => {
    if (l.querySelector("input,select,textarea")) return;
    const c = [l.nextElementSibling, l.parentElement && l.parentElement.querySelector("input,select,textarea")].find(
      (x) => x && /^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName)
    );
    if (!c) return;
    if (!c.id) c.id = "f" + ++uid;
    l.setAttribute("for", c.id);
  });
  $$("textarea:not([aria-labelledby])").forEach((a) => {
    const h =
      a.previousElementSibling && /^(B|H2|H3)$/.test(a.previousElementSibling.tagName)
        ? a.previousElementSibling
        : a.closest(".card") && a.closest(".card").querySelector("h2");
    if (!h) return;
    if (!h.id) h.id = "h" + ++uid;
    a.setAttribute("aria-labelledby", h.id);
  });
}
function xlate() {
  linkLabels();
  const els = $$(".tx");
  const bar = $("#xlBar");
  const need = new Set();
  els.forEach((el) => {
    const en = el.dataset.en || (el.dataset.en = el.textContent);
    if (LANG === "en") {
      el.textContent = en;
      return;
    }
    const k = LANG + "|" + en;
    if (XC[k]) el.textContent = XC[k];
    else {
      el.textContent = en;
      need.add(en);
    }
  });
  if (LANG === "en" || !need.size) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  if (!sample) {
    $("#xlMsg").textContent = t("xl_none");
    $("#xlBtn").hidden = true;
    return;
  }
  $("#xlBtn").hidden = !xFailed;
  if (!xBusy && !xFailed) runXl([...need]);
  else if (xFailed) $("#xlMsg").textContent = t("xl_fail");
}
async function runXl(list) {
  xBusy = true;
  xFailed = false;
  $("#xlMsg").textContent = t("xl_wait");
  const lang = LANG;
  try {
    for (let i = 0; i < list.length; i += 25) {
      const chunk = list.slice(i, i + 25);
      const r = await sample(
        `Translate each English string in this JSON array into ${LANGS[lang][2]}, written in its own script. Keep numbers, units, AQI, PM2.5, N95, HEPA, CO₂ and brand names unchanged. Use simple everyday wording a family would understand. Return ONLY a JSON array of strings, same length and order.\n\n${JSON.stringify(chunk)}`,
        { modelTier: "quick", cache: true, mode: "translate" }
      );
      const a = r.text.indexOf("["),
        b = r.text.lastIndexOf("]");
      const arr = JSON.parse(r.text.slice(a, b + 1));
      if (!Array.isArray(arr) || arr.length !== chunk.length) throw new Error("shape");
      chunk.forEach((en, j) => {
        XC[lang + "|" + en] = String(arr[j]);
      });
      if (lang !== LANG) break;
    }
    sv("ss_xc", XC);
  } catch (e) {
    xFailed = true;
  }
  xBusy = false;
  xlate();
}
$("#xlBtn").addEventListener("click", () => {
  xFailed = false;
  xlate();
});
