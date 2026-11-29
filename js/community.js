"use strict";
/* Community tab: pledges, reports and school toolkit */
/* ---------- community layer ---------- */
const PLEDGES = [
  "No burning of leaves, waste or wood, and I will speak up if I see it",
  "Carpool, metro or bus at least 2 days a week",
  "Switch off engines at red lights and school gates",
  "Move kids' play and PE indoors when AQI is above 200",
  "Wear a fitted N95, not cloth, outdoors on bad-air days",
  "No firecrackers, incense or coils indoors",
  "Check on an elderly neighbour on Poor-or-worse days",
  "Share the daily AQI in my building or school group"
];
const RTYPES = {
  waste: ["open burning of waste or leaves", "कचरा/पत्ते खुले में जलाना"],
  dust: ["construction dust without water sprinkling or covering", "निर्माण स्थल की धूल (बिना पानी छिड़काव/ढकाव)"],
  idle: ["idling or smoky vehicles", "वाहनों का लगातार चालू रहना / धुआँ छोड़ते वाहन"],
  ind: ["industrial or brick-kiln smoke", "फैक्ट्री या ईंट-भट्ठे का धुआँ"],
  oth: ["a local pollution source", "स्थानीय प्रदूषण स्रोत"]
};
let pledges = ld("ss_pledges", []),
  rooms = ld("ss_rooms", []);
function ta(id, text) {
  return `<textarea id="${id}" readonly>${esc(text)}</textarea><div class="copyrow"><button class="sec" data-copy="${id}">Copy</button></div>`;
}
function reportText() {
  const g = (id) => ($("#" + id) ? $("#" + id).value : "") || "";
  const type = g("rType") || "waste",
    hi = g("rLang") === "hi",
    c = ctx(),
    place = g("rPlace") || "[location]",
    det = g("rDet"),
    now = new Date().toLocaleString();
  if (hi)
    return `सेवा में,\nक्षेत्रीय अधिकारी / नगर आयुक्त,\n${S.city}\n\nविषय: ${RTYPES[type][1]} की शिकायत\n\nमैं ${now} को ${place} पर ${RTYPES[type][1]} की सूचना देना चाहता/चाहती हूँ। ${det}\n${S.city} में अभी वायु गुणवत्ता ${S.aqi} (${bandName(c.bi)}) है, जिससे बच्चों और बुज़ुर्गों सहित निवासियों को परेशानी हो रही है। कृपया कार्रवाई करें और सूचित करें।\n\nनाम / संपर्क: ______\n[स्थान और समय के साथ फोटो/वीडियो संलग्न करें]`;
  return `To,\nThe Regional Officer / Municipal Commissioner,\n${S.city}\n\nSubject: Complaint regarding ${RTYPES[type][0]}\n\nI wish to report ${RTYPES[type][0]} at ${place} on ${now}. ${det}\nAir quality in ${S.city} is currently AQI ${S.aqi} (${BANDS[c.bi] ? bandName(c.bi) : ""}). This affects residents including children and elderly people. Kindly take action and confirm.\n\nName / contact: ______\n[Attach a photo or video with location and time]`;
}
function schoolPolicy() {
  return `AIR-QUALITY POLICY (suggested template, adapt with your school and a doctor)\n\nAQI up to 100: normal activities.\nAQI 101–200: no heavy or long outdoor exertion for students with asthma; shorten outdoor sports.\nAQI 201–300: PE, sports and assembly move indoors; outdoor break limited to 10 minutes; N95 offered for staff on duty at the gate.\nAQI 301–400: all outdoor activity stops; windows closed; purifiers or filtered rooms in use; parents of sensitive children informed.\nAQI above 400: consider remote learning or early closure; only essential staff on site.\n\nAQI is read each morning at 7:00 from the official monitor nearest to the school and posted at the gate and in the parents' group.\nBus and drop-off: engines off while waiting; encourage carpools and walking buses on low-AQI days.`;
}
function parentMsg() {
  const c = ctx();
  const act = [
    "Normal day.",
    "Sensitive children should take it easy outdoors.",
    "Keep outdoor play short and light today.",
    "Outdoor activity is cancelled; indoor PE only. Please send an N95 for children who must walk.",
    "No outdoor activity today. Please keep children indoors after school.",
    "Severe air today. Outdoor activity stopped; please keep children home if they have breathing problems."
  ][c.bi];
  return `Air alert for ${S.city}: AQI ${S.aqi} (${bandName(c.bi)}) today. ${act} Tips: windows closed, purifier on if you have one, wet-mop rather than sweep. Please share with other parents.`;
}
function renderCommunity(c) {
  const done = pledges.length;
  $("#p-community").innerHTML =
    `<div class="note tx">Air is shared. One household can cut its own dose, but streets and schools change everyone's.</div>
  <div class="card"><h2 class="tx">Neighbourhood pledge board</h2>
   ${PLEDGES.map((p, i) => `<label class="chk"><input type="checkbox" data-p="${i}" ${pledges.includes(i) ? "checked" : ""}><span class="tx">${esc(p)}</span></label>`).join("")}
   <div class="my8"><b>${done}/${PLEDGES.length}</b> <span class="small tx">pledges taken</span></div>
   <div class="bar"><div class="tr"><div class="fl" data-w="${(done / PLEDGES.length) * 100}" data-bg="#1f6f6b"></div></div></div>
   ${ta("shareTxt", `I've taken ${done} clean-air pledges for ${S.city}. Today's AQI is ${S.aqi}. Join me and share the daily AQI in our building/school group.`)}
   <div class="small tx">Pledges are stored on this device. A street-wide leaderboard needs a shared backend, which is a natural next step.</div></div>
  <div class="card"><h2 class="tx">Report a pollution source</h2>
   <div class="row"><div><label class="tx">What did you see?</label><select id="rType"><option value="waste">Burning of waste / leaves</option><option value="dust">Construction dust</option><option value="idle">Idling / smoky vehicles</option><option value="ind">Factory or brick-kiln smoke</option><option value="oth">Other</option></select></div>
   <div><label class="tx">Draft language</label><select id="rLang"><option value="en">English</option><option value="hi">हिन्दी</option></select></div></div>
   <label class="tx">Where (street / landmark)</label><input type="text" id="rPlace">
   <label class="tx">Details (optional)</label><input type="text" id="rDet">
   <div id="rOut" class="mt10"></div>
   <div class="small tx">Send it to your state or city pollution control board, your municipal helpline or complaint app, or the CPCB SAMEER app (India). Attach a time-stamped photo.</div></div>
  <div class="card"><h2 class="tx">Clean-air rooms near you</h2>
   <div class="small tx">Add places where vulnerable neighbours can spend smoggy days: a library, clinic, community hall or mall with filtered or air-conditioned space.</div>
   <div class="row mt6"><input type="text" id="rmName" placeholder="Place name" class="f2"><select id="rmType" data-al="a_rtype" class="f1"><option>Library</option><option>Clinic</option><option>Community hall</option><option>Mall / cinema</option><option>Other</option></select></div>
   <input type="text" id="rmNote" placeholder="Hours, purifier or AC, who can come" class="mt6"><div class="mt6"><button class="pri" id="rmAdd">+</button></div>
   <div id="rmList"></div></div>
  <div class="card"><h2 class="tx">School and RWA toolkit</h2>
   <b class="tx">AQI policy</b>${ta("polTxt", schoolPolicy())}
   <b class="tx">Parent alert for today</b>${ta("parTxt", parentMsg())}</div>`;
  const upRep = () => {
    $("#rOut").innerHTML = ta("repTxt", reportText());
  };
  upRep();
  ["#rType", "#rLang", "#rPlace", "#rDet"].forEach((s) => $(s).addEventListener("input", upRep));
  $$("[data-p]").forEach(
    (cb) =>
      (cb.onchange = () => {
        const i = +cb.dataset.p;
        pledges = cb.checked ? [...new Set([...pledges, i])] : pledges.filter((x) => x !== i);
        sv("ss_pledges", pledges);
        renderCommunity(ctx());
        xlate();
      })
  );
  const rl = () => {
    $("#rmList").innerHTML = rooms
      .map(
        (r, i) =>
          `<div class="room"><div><b>${esc(r.n)}</b> · ${esc(r.t)}<div class="small">${esc(r.o)}</div></div><button class="sec" data-rm="${i}">✕</button></div>`
      )
      .join("");
    $$("[data-rm]").forEach(
      (b) =>
        (b.onclick = () => {
          rooms.splice(+b.dataset.rm, 1);
          sv("ss_rooms", rooms);
          rl();
        })
    );
  };
  rl();
  $("#rmAdd").onclick = () => {
    const n = $("#rmName").value.trim();
    if (!n) return;
    rooms.push({ n, t: $("#rmType").value, o: $("#rmNote").value.trim() });
    sv("ss_rooms", rooms);
    $("#rmName").value = $("#rmNote").value = "";
    rl();
  };
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]");
  if (!b) return;
  const ta_ = document.getElementById(b.dataset.copy);
  ta_.select();
  try {
    await navigator.clipboard.writeText(ta_.value);
    b.textContent = "✔";
  } catch (err) {
    try {
      document.execCommand("copy");
      b.textContent = "✔";
    } catch (e2) {
      b.textContent = "Ctrl+C";
    }
  }
  setTimeout(() => (b.textContent = "Copy"), 1500);
});
