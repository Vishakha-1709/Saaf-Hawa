"use strict";
/* Builders for the Today, Indoor, Swaps and What-if tabs */
/* ================= content builders ================= */
function item(title, why, imp) {
  return `<div class="item"><b class="tx">${esc(title)}</b>${imp ? `<span class="tag t-${imp}">${esc(t("tag_" + imp))}</span>` : ""}${why ? `<span class="why"><i>${esc(t("why"))}</i> <span class="tx">${esc(why)}</span></span>` : ""}</div>`;
}
const blk = (title, sub, items) => `<div class="blk"><h3>${esc(title)} <span>${sub}</span></h3>${items.join("")}</div>`;

function dayBlocks(c) {
  const e = c.ei,
    mode = S.commute,
    mor = [],
    mid = [],
    eve = [],
    nig = [];
  if (e >= 3)
    mor.push(
      item(
        "Do exercise and school assembly indoors today",
        "Cold, still air traps smoke and vehicle exhaust near the ground, so early morning is often the worst of the day. Heavy breathing pulls more particles deep into the lungs.",
        "High"
      )
    );
  else if (e === 2)
    mor.push(
      item(
        "Keep morning workouts light, or shift them to late morning",
        "Moderate air is fine for most people, but the early haze is usually thicker than the afternoon reading.",
        "Medium"
      )
    );
  else
    mor.push(
      item(
        "Normal outdoor routine is fine",
        "Air is within a comfortable range, so the benefits of activity outweigh the risk.",
        ""
      )
    );
  if (mode === "wfh")
    mor.push(
      item(
        "Stay in. You already skip the commute exposure",
        "Fewer minutes next to traffic means fewer of the highest-concentration breaths.",
        "High"
      )
    );
  else if (e >= 3 && (mode === "two" || mode === "walk"))
    mor.push(
      item(
        "Wear a well-fitted N95/FFP2 for the ride or walk",
        "You are in the traffic plume with no barrier. A fitted N95 can cut particles you breathe in by roughly 70% in real use, but cloth or loose masks do little.",
        "High"
      )
    );
  else if (e >= 3 && (mode === "bus" || mode === "metro"))
    mor.push(
      item(
        "Carry an N95 for platforms and bus stops",
        "Waiting at roadside stops is where most of your exposure on public transport comes from.",
        "Medium"
      )
    );
  else if (e >= 3 && (mode === "car" || mode === "carpool"))
    mor.push(
      item(
        "Windows up, AC on recirculate, and check the cabin filter",
        "Cabin air filters trap a good share of particles only when they are clean and the vent is on recirculate.",
        "Medium"
      )
    );
  if (e <= 3)
    mid.push(
      item(
        "Air the house for 10–15 min around 1–4 pm",
        "Midday sun lifts the haze a little, so this is the least-bad time to swap stale indoor air.",
        "Medium"
      )
    );
  else
    mid.push(
      item(
        "Keep windows shut all day. Run errands in this window only if essential",
        "Even the best hour is still above safe levels, and indoor air leaks outward fast if windows are opened.",
        "High"
      )
    );
  if (S.kids)
    mid.push(
      item(
        e >= 3 ? "Move children's playtime indoors" : "Outdoor play is okay in short bursts",
        e >= 3
          ? "Children breathe faster for their size and their lungs are still developing, so the same air does more damage."
          : "Watch for coughing or wheeze and bring them in if it starts.",
        e >= 3 ? "High" : ""
      )
    );
  if (S.elderly || S.resp)
    mid.push(
      item(
        "Keep rescue inhalers and prescribed medicines within reach",
        "Smog days are when flare-ups happen. Check with your doctor on a written action plan.",
        "High"
      )
    );
  eve.push(
    item(
      e >= 2 ? "Skip the evening walk. Pollution rises again at dusk" : "A short evening walk is fine",
      "Temperatures drop, the air layer gets shallower and rush-hour traffic adds exhaust at the same time.",
      e >= 3 ? "High" : "Medium"
    )
  );
  if (S.cook === "bio")
    eve.push(
      item(
        "Cook outdoors or with a hood or open vent, and keep kids away",
        "Burning solid fuel indoors makes PM2.5 inside the home often higher than outside. This is one of the biggest controllable sources.",
        "High"
      )
    );
  else
    eve.push(
      item(
        "Switch on the chimney or exhaust fan while cooking, and for 10 min after",
        "Frying and high-heat tadka release fine particles and NO₂ that otherwise linger in the home.",
        "Medium"
      )
    );
  if (S.heat === "burn")
    eve.push(
      item(
        "Replace the bonfire with layers, a hot-water bottle or an electric heater",
        "Burning wood or waste puts out far more smoke per unit of heat than any other source in your day, and your own street breathes it.",
        "High"
      )
    );
  nig.push(
    item(
      S.pur === "yes"
        ? "Run the purifier in the bedroom with doors shut"
        : "Make the bedroom your clean room: doors shut, gaps sealed",
      "You spend about eight hours there. Lowering particles in that one room cuts a large share of your daily dose.",
      "High"
    )
  );
  nig.push(
    item(
      "Change clothes and wash face and hands when you come home",
      "Fine soot rides in on hair and clothes and gets released inside.",
      "Low"
    )
  );
  return (
    blk(t("morning"), "6–10", mor) +
    blk(t("midday"), "11–16", mid) +
    blk(t("evening"), "16–21", eve) +
    blk(t("night"), "21+", nig)
  );
}
function bars(rows) {
  const max = Math.max(...rows.map((r) => r.v), 1);
  return (
    `<div class="bars">` +
    rows
      .map(
        (r) =>
          `<div class="bar"><div class="nm">${r.n}</div><div class="tr"><div class="fl" data-w="${Math.max(2, (r.v / max) * 100)}" data-bg="${r.c}"></div></div><div class="v"><b>${r.v.toFixed(1)}</b> cig-eq</div></div>`
      )
      .join("") +
    `</div>`
  );
}

const hr12 = (h) => {
  h = +h;
  return (h % 12 || 12) + (h < 12 ? " am" : " pm");
};
function forecastCard() {
  if (!LIVE || !LIVE.hrs.length) return "";
  const H = LIVE.hrs,
    mx = Math.max(...H.map((x) => x.aqi), 100),
    w = 480,
    hh = 110,
    bw = w / H.length;
  let svg = `<svg viewBox="0 0 ${w} ${hh + 22}" role="img" aria-label="AQI forecast">`;
  H.forEach((x, i) => {
    const h = Math.max(2, (x.aqi / mx) * hh);
    svg += `<rect x="${(i * bw + 1).toFixed(1)}" y="${(hh - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${BANDS[bandIdx(x.aqi)].c}"><title>${x.t.slice(5, 10)} ${x.t.slice(11, 16)} · AQI ${x.aqi}</title></rect>`;
    const hr = +x.t.slice(11, 13);
    if (hr % 6 === 0)
      svg += `<text x="${(i * bw).toFixed(1)}" y="${hh + 14}" font-size="9" fill="#5d6b70">${hr === 0 ? x.t.slice(8, 10) + "/" + x.t.slice(5, 7) : hr12(hr)}</text>`;
  });
  svg += `</svg>`;
  const days = {};
  H.forEach((x) => {
    (days[x.t.slice(0, 10)] = days[x.t.slice(0, 10)] || []).push(x);
  });
  const keys = Object.keys(days).slice(0, 2);
  const lines = keys
    .map((k, i) => {
      const d = days[k],
        day = d.filter((x) => +x.t.slice(11, 13) >= 7 && +x.t.slice(11, 13) <= 19),
        pool = day.length ? day : d;
      const bestH = pool.reduce((a, b) => (b.aqi < a.aqi ? b : a)),
        worstH = d.reduce((a, b) => (b.aqi > a.aqi ? b : a));
      return `<div><b>${esc(t(i === 0 ? "today_l" : "tom_l"))}:</b> ${esc(t("best"))} ≈ <b>${hr12(+bestH.t.slice(11, 13))}</b> (AQI ${bestH.aqi}) · ${esc(t("worst"))} ≈ <b>${hr12(+worstH.t.slice(11, 13))}</b> (AQI ${worstH.aqi})</div>`;
    })
    .join("");
  return `<div class="card fc"><h2>${esc(t("fc_title"))}</h2>${svg}${lines}</div>`;
}

function atmosCard() {
  const w = LIVE && LIVE.wx;
  if (!w) return "";
  const col = { trapped: "#d6372c", fair: "#d99a0b", clear: "#2e9e5b" }[w.verdict] || "#888";
  const lab = { trapped: "Trapped", fair: "Limited mixing", clear: "Ventilating" }[w.verdict] || "";
  return `<div class="card"><h2 class="tx">The atmosphere right now</h2>
  <div class="row wrapgap">
   <div><div class="small">🌡️ Temp</div><b>${Math.round(w.temp)}°C</b></div>
   <div><div class="small">💧 Humidity</div><b>${Math.round(w.rh)}%</b></div>
   <div><div class="small">🌬️ Wind</div><b>${Math.round(w.wind)} km/h</b></div>
   <div><div class="small">☁️ Mixing height</div><b>${Math.round(w.blh)} m</b></div>
   <div><div class="small">Dispersion</div><b data-color="${col}">${lab}</b></div></div>
  <div class="tx">${esc(atmosSentence())}</div>
  <div class="small tx mt6">Mixing height is how high pollution can spread upward. On cold, still winter days it collapses to a few hundred metres, the main reason smog is worst in the morning and at night. Ventilation index = mixing height × wind speed (rule of thumb: under 2000 m²/s is poor).</div></div>`;
}
function renderToday(c) {
  const base = exposure(c.C, baseScenario()),
    plan = exposure(c.C, planScenario(c));
  const red = base > 0 ? Math.round((1 - plan / base) * 100) : 0;
  $("#p-today").innerHTML =
    (c.sens && c.ei !== c.bi
      ? `<div class="note tx">Because someone in your household is more sensitive, advice is applied one level stricter than today's official band.</div>`
      : "") +
    `<div class="note"><b>${esc(t("h" + c.ei))}</b></div>` +
    atmosCard() +
    forecastCard() +
    `<div class="card"><h2>${esc(t("impact_title"))}</h2>
    ${bars([
      { n: esc(t("usual")), v: base / CIG, c: BANDS[c.bi].c },
      { n: esc(t("withplan")), v: plan / CIG, c: "#1f6f6b" }
    ])}
    <div>${esc(t("cut", { n: "§" })).replace("§", `<span class="big2">${red}%</span>`)}</div>
    <div class="small tx mt6">Outside air ≈ ${Math.round(c.C)} µg/m³ PM2.5, equal to roughly ${(c.C / CIG).toFixed(1)} cigarettes a day if you breathed it for 24 h (rule of thumb: 22 µg/m³ ≈ 1 cigarette). The model uses your hours outdoors, how leaky the house is, mask fit and purifier.</div>
    <div class="small mt6"><a href="#" data-go="whatif">${esc(t("tab_whatif"))} →</a></div></div>` +
    `<div class="blocks">${dayBlocks(c)}</div>`;
}

function renderIndoor(c) {
  const has = S.pur === "yes",
    it = [];
  if (has)
    it.push(
      item(
        "Run your purifier continuously on low in the bedroom, and move it to the living room by day",
        "Particles keep arriving through gaps, so a purifier only helps while it is running. Low and steady is quieter and cheaper than bursts on high. Keep it a metre from walls and replace the filter on schedule.",
        "High"
      )
    );
  else {
    it.push(
      item(
        "Buy a HEPA purifier sized to the room",
        "Look for a clean-air delivery rate (CADR) of about two-thirds of the floor area in sq ft. Start with the bedroom. This is the single most effective indoor step.",
        "High"
      )
    );
    it.push(
      item(
        "Or build a DIY box-fan filter (Corsi-Rosenthal cube)",
        "A box fan with four MERV-13 style filters taped into a cube removes particles about as well as many commercial units, at a fraction of the price. Fan on, filters facing out.",
        "High"
      )
    );
  }
  it.push(
    item(
      "Seal gaps: draught strips on doors and windows, a rolled towel under the bedroom door",
      "Smog leaks in through every crack. Slowing air exchange keeps outdoor particles out for longer, especially at night.",
      "Medium"
    )
  );
  it.push(
    item(
      c.ei >= 4 ? "Do not open windows today" : "Ventilate in short bursts at midday, not in the morning or night",
      "Open windows during the haze peak let in outdoor-level PM2.5 within minutes.",
      "Medium"
    )
  );
  it.push(
    item(
      "Damp-mop and wet-wipe instead of dry sweeping",
      "Dry sweeping lifts settled dust back into the air you breathe. A vacuum without a HEPA filter does the same.",
      "Medium"
    )
  );
  it.push(
    item(
      "No incense, mosquito coils, candles or indoor burning",
      "One stick of incense or a coil can raise indoor PM2.5 to well above outdoor smog levels in a closed room.",
      "Medium"
    )
  );
  if (S.cook !== "induction")
    it.push(
      item(
        S.cook === "bio"
          ? "Move off solid-fuel cooking when you can: LPG or induction"
          : "Keep the chimney on, and consider an induction hob for daily cooking",
        "Cooking is the largest indoor particle source in most homes; removing combustion removes the source.",
        "High"
      )
    );
  it.push(
    item(
      "Take shoes off at the door and wash hair and face after being outside",
      "Soot settles on shoes and clothes and spreads through the house.",
      "Low"
    )
  );
  it.push(
    item(
      "Don't count on houseplants",
      "Plants do not clean room air at a meaningful rate. You would need hundreds in a room to match one purifier. Enjoy them, but don't rely on them.",
      "Myth"
    )
  );
  it.push(
    item(
      'Avoid "ozone" or ion-generating air cleaners',
      "They can add ozone, which irritates lungs and does not remove smog particles well. Choose HEPA filtration.",
      "Myth"
    )
  );
  $("#p-indoor").innerHTML =
    `<div class="note tx">Winter smog is mostly PM2.5, particles small enough to cross from the lungs into the blood. Indoors, you can control the dose much more than outdoors. These are ranked by effect for your home.</div><div class="card">${it.join("")}</div>`;
}

function renderSwaps(c) {
  const m = S.commute,
    km = S.km,
    d = S.days,
    cur = CO2[m] * km * 2 * d * 4.3,
    swaps = [];
  if (m === "car")
    swaps.push(
      item(
        "Carpool or take the metro two days a week",
        "Fewer cars means less exhaust at the places where kids and walkers breathe. Each shared seat also cuts your own CO₂ share.",
        "High"
      )
    );
  if (m === "two" || m === "car" || m === "carpool")
    swaps.push(
      item(
        "Turn the engine off at red lights over 30 s and keep tyres inflated",
        "Idling puts out fuel burn with zero distance. Under-inflated tyres raise fuel use.",
        "Low"
      )
    );
  swaps.push(
    item(
      "Do errands in one trip, or use delivery batching",
      "Cold starts are the most polluting minutes of a petrol engine's trip.",
      "Medium"
    )
  );
  swaps.push(
    item(
      "Compost garden waste, and never burn leaves, plastic or rubbish",
      "Open burning produces thick toxic smoke at ground level, and it is one of the cheapest sources for a street to eliminate.",
      "High"
    )
  );
  swaps.push(
    item(
      "Choose LPG, PNG or induction over wood, dung or coal",
      "Clean fuels remove the smoke at the source, inside the home where it hurts most.",
      "High"
    )
  );
  swaps.push(
    item(
      "Skip firecrackers; swap in diyas, lights or community events",
      "Fireworks add a sharp spike of metal-laden PM on top of winter inversion nights.",
      "Medium"
    )
  );
  swaps.push(
    item(
      "When replacing a vehicle, look at CNG or electric",
      "Tailpipe particles and NOx fall sharply, and so do running costs over a few years.",
      "Medium"
    )
  );
  $("#p-swaps").innerHTML = `<div class="card"><h2 class="tx">Commute swap calculator</h2>
  <div class="row"><div><label class="tx">Switch to</label><select id="altMode">${Object.keys(CO2)
    .filter((k) => k !== m)
    .map(
      (k) => `<option value="${k}" ${k === (m === "metro" ? "walk" : "metro") ? "selected" : ""}>${esc(t(k))}</option>`
    )
    .join("")}</select></div>
  <div><label class="tx">On how many days a week</label><input type="number" id="altDays" min="0" max="7" value="${Math.min(2, d)}"></div></div>
  <div id="altOut" class="mt12"></div>
  <div class="small tx">Estimate: about ${CO2[m].toFixed(2)} kg CO₂ per passenger-km for your current mode, 2 trips a day, 4.3 weeks a month. Real figures vary by vehicle and load.</div></div>
  <div class="card">${swaps.join("")}</div>`;
  const upd = () => {
    const a = $("#altMode").value,
      n = Math.min(d, Math.max(0, +$("#altDays").value || 0)),
      s = (CO2[m] - CO2[a]) * km * 2 * n * 4.3;
    $("#altOut").innerHTML =
      cur > 0
        ? `<div>${esc(t(m))} → <b>${esc(t(a))}</b> × ${n}/wk: <span class="big2">${s >= 0 ? "−" : "+"}${Math.abs(s).toFixed(0)} kg CO₂</span> / month (now ≈ ${cur.toFixed(0)} kg)</div>`
        : `<div>0 kg CO₂ ✔</div>`;
  };
  $("#altMode").onchange = upd;
  $("#altDays").oninput = upd;
  upd();
}

function renderWhatIf(c) {
  if (!wInit) {
    const p = planScenario(c);
    W = { out: S.out, mask: p.mask, closed: p.closed, pur: p.pur };
    wInit = true;
  }
  const base = exposure(c.C, baseScenario()),
    sc = exposure(c.C, W),
    red = Math.round((1 - sc / base) * 100);
  $("#p-whatif").innerHTML = `<div class="card"><h2 class="tx">Try your own combination</h2>
  <div class="row"><div><label class="tx">Hours outdoors</label><input type="range" id="wOut" min="0" max="8" step="0.5" value="${W.out}"><div class="small"><b id="wOutV">${W.out}</b> h</div></div>
  <div><label class="tx">Mask outdoors</label><select id="wMask"><option value="none">—</option><option value="surg">Surgical / cloth</option><option value="n95">N95 / FFP2 (fitted)</option></select></div></div>
  <label class="chk"><input type="checkbox" id="wClosed" ${W.closed ? "checked" : ""}> <span class="tx">Keep windows closed at home</span></label>
  <label class="chk"><input type="checkbox" id="wPur" ${W.pur ? "checked" : ""}> <span class="tx">Run a HEPA purifier (or DIY box-fan filter)</span></label>
  ${bars([
    { n: esc(t("usual")), v: base / CIG, c: BANDS[c.bi].c },
    { n: "✔", v: sc / CIG, c: "#1f6f6b" }
  ])}
  <div>${red >= 0 ? "−" : "+"}<span class="big2">${Math.abs(red)}%</span></div>
  <div class="small tx mt8">Assumptions (rough): closed windows let in ~50% of outdoor PM2.5, open ~80%; a purifier cuts the remainder by ~60%; a surgical or cloth mask passes ~75%; a fitted N95 passes ~30% in real-world use (5% on a perfect fit); 1 cigarette-equivalent = 22 µg/m³ for 24 h.</div></div>`;
  $("#wMask").value = W.mask;
  const upd = () => {
    W = { out: +$("#wOut").value, mask: $("#wMask").value, closed: $("#wClosed").checked, pur: $("#wPur").checked };
    renderWhatIf(ctx());
    xlate();
  };
  ["#wOut", "#wMask", "#wClosed", "#wPur"].forEach((s) => ($(s).onchange = upd));
  $("#wOut").oninput = (e) => {
    $("#wOutV").textContent = e.target.value;
  };
}
