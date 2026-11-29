"use strict";
/* Start-up: runs after every other script is loaded */
/* ---------- init ---------- */
$("#lang").innerHTML = Object.keys(LANGS)
  .map((k) => `<option value="${k}">${LANGS[k][0]}</option>`)
  .join("");
$("#lang").value = LANG;
$("#lang").addEventListener("change", (e) => {
  LANG = e.target.value;
  save();
  applyStatic();
  buildChips();
  setAiNote();
  renderAll();
  setVA(vaOn ? "listen" : "");
});
if (!SR && !hasClaude) $("#mic").style.display = "none";
applyStatic();
buildPresets();
buildChips();
fillForm();
var greetEl = addMsg("assistant", "…");
renderAll();
setVA("");
initCaps();
fetchLive();
setInterval(
  () => {
    if (S.lat != null && !document.hidden) fetchLive();
  },
  15 * 60 * 1000
);
