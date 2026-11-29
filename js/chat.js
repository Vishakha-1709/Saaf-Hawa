"use strict";
/* AI chat, voice input and the hands-free voice assistant */
/* ---------- AI chat + voice ---------- */
let chatHistory = [],
  busy = false,
  setAiNote = () => {};
const KB = [
  [
    /mask|n95|ffp2|respirator/,
    "**Masks:** wear a well-fitted N95/FFP2/KN95 outdoors on Poor-or-worse days. It must seal around nose and cheeks (beards break the seal). Cloth and loose surgical masks block little fine smoke. For kids, use a child-size mask that fits; if none fits, keep them indoors."
  ],
  [
    /diy|corsi|box fan|cheap|budget|afford/,
    "**DIY purifier:** tape four MERV-13 (or better) filters into a cube around a box fan, with a cardboard top. Run it in the bedroom on medium. It costs a fraction of a branded purifier and works comparably well on particles."
  ],
  [
    /purifier|hepa/,
    "**Purifier:** pick true HEPA with a CADR of about two-thirds of the room's floor area in sq ft. Start in the bedroom, doors and windows shut, run continuously on low, replace filters on schedule. Avoid ozone/ionizer models."
  ],
  [/plant/, "**Plants:** they don't clean room air meaningfully. A purifier does hundreds of times more."],
  [
    /cook|kitchen|chulha|stove/,
    "**Cooking:** use the chimney/exhaust fan during and 10 minutes after cooking, and avoid very high-heat frying on smog days. If you cook on wood or dung, moving to LPG or induction is the biggest single change."
  ],
  [
    /school|child|kid|baby|toddler/,
    "**Children:** on Poor-or-worse days keep outdoor play and PE indoors, avoid busy roads, and watch for cough, wheeze or tight chest. Ask the school for an AQI policy (see the Community tab)."
  ],
  [
    /walk|run|jog|exercise|workout|yoga|gym|cycle/,
    "**Exercise:** above about 200 AQI, move workouts indoors. Hard breathing multiplies the dose. If you must go out, choose the cleanest hour in the forecast, a park away from traffic, and low intensity."
  ],
  [
    /window|vent|air out|open/,
    "**Ventilation:** on Poor-or-worse days keep windows shut. When AQI is Moderate or better, air out for 10–15 minutes around 1–4 pm."
  ],
  [
    /incense|agarbatti|candle|coil|burn|bonfire|leaf|firecracker|cracker/,
    "**Burning:** avoid incense, coils, candles, bonfires and firecrackers. They produce a lot of fine smoke per minute and are among the easiest sources to remove."
  ],
  [
    /car|drive|commute|metro|bus|bike|scooter|two-wheeler/,
    "**Commute:** in a car use recirculate mode and a fresh cabin filter. On two-wheelers or walking, an N95 is the most useful step. Where possible switch some days to metro or bus."
  ],
  [
    /heat|warm|cold|blanket|heater/,
    "**Staying warm:** use layers, blankets and electric heaters rather than burning wood, coal or rubbish."
  ]
];
function localAnswer(q) {
  const hit = KB.filter((k) => k[0].test(q.toLowerCase()))
    .slice(0, 2)
    .map((k) => k[1]);
  const c = ctx();
  if (hit.length) return hit.join("\n\n");
  return `Today's AQI in ${S.city} is **${S.aqi} (${bandName(c.bi)})**. A good default: ${c.ei >= 3 ? "stay mostly indoors, shut windows, run a purifier, and wear an N95 for essential trips" : c.ei === 2 ? "keep outdoor time short and light, especially for sensitive family members" : "carry on as usual and keep good indoor habits"}. Ask about masks, purifiers, cooking, kids, commuting or exercise for specifics.`;
}
function md(s) {
  const lines = esc(s).split("\n");
  let out = "",
    ul = false;
  for (let l of lines) {
    l = l.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    const m = l.match(/^\s*[-*•]\s+(.*)/);
    if (m) {
      if (!ul) {
        out += "<ul>";
        ul = true;
      }
      out += `<li>${m[1]}</li>`;
    } else {
      if (ul) {
        out += "</ul>";
        ul = false;
      }
      out += l.trim() ? `<div>${l}</div>` : `<div class="gap6"></div>`;
    }
  }
  return out + (ul ? "</ul>" : "");
}
let spTok = 0,
  speaking = false;
function speak(text, cb) {
  const my = ++spTok;
  speaking = true;
  const done = () => {
    if (my === spTok) {
      speaking = false;
      if (cb) cb();
    }
  };
  try {
    if (!window.speechSynthesis) {
      done();
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(
      text
        .replace(/\*\*/g, "")
        .replace(/^\s*[-*•]\s+/gm, "")
        .replace(/[#_`]/g, "")
    );
    u.lang = LANGS[LANG][1];
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
  } catch (e) {
    done();
  }
}
function stopSpeaking() {
  spTok++;
  speaking = false;
  try {
    window.speechSynthesis && speechSynthesis.cancel();
  } catch (e) {}
}

/* ---- hands-free voice assistant ---- */
let vaOn = false,
  silentRounds = 0;
function setVA(state) {
  const b = $("#vaBtn");
  b.className = "orb" + (state ? " " + state : "");
  $("#vaStat").textContent =
    state === "listen"
      ? t("va_listen")
      : state === "think"
        ? t("va_think")
        : state === "speak"
          ? t("va_speak")
          : t("va_idle");
}
function bestTimeLine() {
  if (!LIVE || !LIVE.hrs.length) return "";
  const H = LIVE.hrs,
    d = H[0].t.slice(0, 10),
    day = H.filter((x) => x.t.slice(0, 10) === d && +x.t.slice(11, 13) >= 7 && +x.t.slice(11, 13) <= 19);
  const pool = day.length ? day : H.filter((x) => +x.t.slice(11, 13) >= 7 && +x.t.slice(11, 13) <= 19);
  if (!pool.length) return "";
  const b = pool.reduce((a, x) => (x.aqi < a.aqi ? x : a));
  return `${t("best")}: ${hr12(+b.t.slice(11, 13))}, AQI ${b.aqi}.`;
}
function intent(q) {
  // instant answers from live data, no AI needed
  const s = q.toLowerCase(),
    c = ctx();
  const head = t("va_aqi", { city: S.city, n: S.aqi, band: bandName(c.bi) });
  if (/best time|when.*(go|out|walk|run)|कब.*(बाहर|जा)|सबसे अच्छा समय|सर्वोत्तम वेळ/.test(s))
    return bestTimeLine() ? head + " " + bestTimeLine() : head + " " + t("h" + c.ei);
  if (
    /(why|क्यों).*(bad|high|smog|air|pollut|खराब|हवा|प्रदूषण)|atmosphere|inversion|mixing height|weather|wind|मौसम/.test(
      s
    ) &&
    atmosSentence()
  )
    return head + " " + atmosSentence();
  if (
    /\baqi\b|air quality|pollution|smog|हवा|प्रदूषण|एक्यूआई|एक्यू/.test(s) &&
    !/mask|purifier|child|kid|school|cook|window|plant/.test(s)
  )
    return head + " " + t("h" + c.ei);
  if (/today|plan|what should|आज|योजना|आजचा/.test(s) && !/mask|purifier/.test(s)) return head + " " + t("h" + c.ei);
  return null;
}
function startVA() {
  vaOn = true;
  silentRounds = 0;
  setVA("listen");
  startListening();
}
function stopVA() {
  vaOn = false;
  stopSpeaking();
  try {
    dict ? dict.stop() : rec && rec.stop();
  } catch (e) {}
  micState(false);
  viaVoice = false;
  setVA("");
}
$("#vaBtn").addEventListener("click", () => {
  if (!vaOn) {
    if (!SR && !dict) {
      $("#voiceMsg").textContent = "Voice isn't supported in this browser. Try Chrome or Edge.";
      return;
    }
    startVA();
    return;
  }
  if (speaking) {
    stopSpeaking();
    setVA("listen");
    silentRounds = 0;
    startListening();
    return;
  } // tap while speaking = interrupt and talk
  stopVA();
}); // tap while listening or thinking = turn off
function addMsg(role, text) {
  const d = document.createElement("div");
  d.className = "m " + (role === "user" ? "u" : "a");
  d.innerHTML = md(text);
  $("#msgs").appendChild(d);
  $("#msgs").scrollTop = 1e9;
  return d;
}
function addSpk(el, text) {
  if (!window.speechSynthesis) return;
  const b = document.createElement("button");
  b.className = "spk";
  b.type = "button";
  b.textContent = "🔊";
  b.onclick = () => speak(text);
  el.appendChild(b);
}
function systemCtx(voice) {
  const c = ctx(),
    h = [];
  if (S.kids) h.push("children under 12");
  if (S.elderly) h.push("adults 65+");
  if (S.resp) h.push("someone with asthma/COPD/heart condition");
  if (S.preg) h.push("a pregnancy");
  const fc =
    LIVE && LIVE.hrs.length
      ? ` Next-48h AQI forecast (hourly, local time): ${LIVE.hrs
          .filter((x, i) => i % 3 === 0)
          .map((x) => x.t.slice(5, 10) + " " + x.t.slice(11, 13) + "h=" + x.aqi)
          .join(", ")}.`
      : "";
  return `${LANG !== "en" ? "Reply ONLY in " + LANGS[LANG][2] + " (its own script), even if the user or the data is in English. Keep AQI, PM2.5, N95 and numbers as they are. " : ""}You are Saaf Hawa, a practical urban air-quality assistant for families in cities with severe winter smog (especially India). Household profile: city ${S.city}${S.country ? ", " + S.country : ""}; current AQI ${S.aqi} (${bandName(c.bi)}, ≈${Math.round(c.C)} µg/m³ PM2.5)${LIVE && !S.manual ? " (live estimate)" : " (manually set)"}.${fc}${atmosSentence() ? " Atmosphere now: " + atmosSentence() : ""} You have a tool, get_air_and_atmosphere, that fetches live data for any other city: use it for comparisons or other places, and explain weather causes (mixing height, wind, temperature inversion) in plain words. Sensitive members: ${h.join(", ") || "none stated"}; commute: ${t(S.commute)}, ${S.km} km one-way, ${S.days} days/week; outdoors about ${S.out} h/day; cooking: ${S.cook}; heating: ${S.heat}; purifier: ${S.pur}.
Rules: give concrete, low-cost, locally appropriate actions. For each recommendation say briefly WHY it works (cause → effect) and roughly how much it helps (High/Medium/Low, or an approximate % only if well established, e.g. fitted N95 about 70% in real-world use). When forecast data exists, name the best hour to go out. Be honest about uncertainty and myths (houseplants, ozone/ionizer devices, cloth masks). Never diagnose; for chest pain, breathlessness or worsening symptoms advise seeing a doctor. Keep answers under 180 words, short bullets, **bold** sparingly. Reply in ${LANGS[LANG][2]} unless the user writes in another language, in which case use theirs.${voice ? " This reply will be SPOKEN ALOUD: at most 60 words, plain sentences, no markdown, no bullets, no emojis, and say numbers the way a person would speak them." : ""}`;
}
/* the AI can look up live air + atmosphere for ANY city by itself */
const AI_TOOLS = [
  {
    name: "get_air_and_atmosphere",
    description:
      "Get live air quality (AQI on the Indian CPCB scale, PM2.5, PM10), a 48-hour AQI forecast and the current atmosphere (temperature, humidity, wind, mixing height, dispersion verdict) for any city in the world. Call it whenever the user asks about a city other than their own, wants a comparison, or asks why the air is bad.",
    inputSchema: {
      type: "object",
      properties: { city: { type: "string", description: "City name, e.g. Pune" } },
      required: ["city"]
    },
    async execute({ city }) {
      const g = ((await jget(GEO + encodeURIComponent(city))).results || [])[0];
      if (!g) throw new Error("city not found");
      const a = await loadAir(g.latitude, g.longitude);
      return {
        city: g.name,
        country: g.country,
        aqi: a.aqi,
        band: ENG_BANDS[bandIdx(a.aqi)],
        pm25: Math.round(a.pm25),
        pm10: Math.round(a.pm10),
        atmosphere: a.wx,
        forecast_every_3h: a.hrs
          .filter((x, i) => i % 3 === 0)
          .slice(0, 16)
          .map((x) => x.t.slice(5, 16).replace("T", " ") + " AQI " + x.aqi)
      };
    }
  }
];
function setGreeting() {
  if (chatHistory.length || !greetEl) return;
  const c = ctx();
  let g = `${t("va_aqi", { city: S.city, n: S.aqi, band: bandName(c.bi) })} ${t("h" + c.ei)}`;
  const a = atmosSentence();
  if (a && LANG === "en") g += "\n\n" + a;
  g += "\n\n" + t("greet_tail");
  greetEl.innerHTML = md(g);
}
/* ---- cities named inside a question: look them up live instead of assuming the sidebar city ---- */
async function lookupCities(q) {
  const res = [];
  for (const c of cityCandidates(q)) {
    try {
      const g = ((await jget(GEO + encodeURIComponent(c))).results || [])[0];
      if (!g) continue;
      const a = normC(c),
        b = normC(g.name);
      if (!(a === b || a.startsWith(b) || b.startsWith(a))) continue; // the search hit must really match the word
      if (normC(S.city) === b) continue; // already the sidebar city
      if (res.some((r) => normC(r.g.name) === b)) continue;
      res.push({ g, a: await loadAir(g.latitude, g.longitude) });
    } catch (e) {}
    if (res.length >= 2) break;
  }
  return res;
}
const cityText = (l) =>
  `${l.g.name}${l.g.country ? ", " + l.g.country : ""}: AQI ${l.a.aqi} (${ENG_BANDS[bandIdx(l.a.aqi)]}), PM2.5 ${Math.round(l.a.pm25)} µg/m³, PM10 ${Math.round(l.a.pm10)}. ${atmosSentence(l.a.wx)} Next hours AQI: ${l.a.hrs
    .filter((x, i) => i % 6 === 0)
    .slice(0, 6)
    .map((x) => x.t.slice(11, 13) + "h=" + x.aqi)
    .join(", ")}.`;
const cityHuman = (l) =>
  `**${l.g.name}${l.g.country ? ", " + l.g.country : ""}**: AQI **${l.a.aqi}** (${ENG_BANDS[bandIdx(l.a.aqi)]}). PM2.5 ≈ ${Math.round(l.a.pm25)}, PM10 ≈ ${Math.round(l.a.pm10)} µg/m³.${atmosSentence(l.a.wx) ? "\n" + atmosSentence(l.a.wx) : ""}`;
async function localize(text) {
  // built-in answers are English: translate them with the AI when a non-English language is chosen
  if (LANG === "en" || !sample) return text;
  try {
    const r = await sample(
      `Translate this text into ${LANGS[LANG][2]}, written in its own script. Keep markdown ** markers, numbers, units, AQI, PM2.5, N95 and city names unchanged. Return only the translation.\n\n${text}`,
      { modelTier: "quick", cache: true, mode: "translate" }
    );
    return r.text || text;
  } catch (e) {
    return text;
  }
}
async function ask(q) {
  if (busy || !q.trim()) return;
  busy = true;
  $("#sendBtn").disabled = true;
  addMsg("user", q);
  const el = addMsg("assistant", "…");
  let ans;
  if (vaOn) setVA("think");
  const lookups = await lookupCities(q);
  chatHistory.push({
    role: "user",
    content:
      q +
      (lookups.length
        ? "\n\n[Live data just fetched for the city or cities the user named. Answer about THESE cities and use these exact numbers: " +
          lookups.map(cityText).join(" | ") +
          "]"
        : "")
  });
  const quick = vaOn && !lookups.length ? intent(q) : null;
  if (quick) {
    ans = quick;
    el.innerHTML = md(ans);
  } else
    try {
      if (!sample) throw { code: "none" };
      const msgs = chatHistory.map((m) => ({ ...m }));
      msgs[0].content = systemCtx(vaOn) + "\n\nConversation:\n\n" + msgs[0].content;
      const r = await sample(msgs, {
        cache: false,
        modelTier: "quick",
        tools: AI_TOOLS,
        onText: ({ text }) => {
          el.innerHTML = md(text);
          $("#msgs").scrollTop = 1e9;
        }
      });
      ans = r.text;
      el.innerHTML = md(ans);
    } catch (err) {
      ans = lookups.length ? lookups.map(cityHuman).join("\n\n") : localAnswer(q);
      ans = await localize(ans);
      el.innerHTML =
        md(ans) +
        (err && err.code === "error" && err.message
          ? `<div class="small err mt6">AI error: ${esc(err.message)}</div>`
          : "");
    }
  lookups.forEach((l) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sec citybtn";
    b.textContent = "📍 Set " + l.g.name + " as my city";
    b.onclick = () => pickCity(l.g.name, l.g.country || "", l.g.latitude, l.g.longitude);
    el.appendChild(b);
  });
  chatHistory.push({ role: "assistant", content: ans });
  busy = false;
  $("#sendBtn").disabled = false;
  if (vaOn) {
    setVA("speak");
    speak(ans, () => {
      if (vaOn) {
        setVA("listen");
        startListening();
      }
    });
  } else {
    addSpk(el, ans);
    if ($("#readAloud").checked) speak(ans);
  }
}
$("#sendForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("#q").value;
  $("#q").value = "";
  ask(v);
});
function buildChips() {
  const C = ["c1", "c2", "c3", "c4", "c5"].map((k) => t(k));
  $("#chips").innerHTML = C.map((x) => `<button type="button">${esc(x)}</button>`).join("");
}
$("#chips").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) ask(b.textContent);
});

/* voice input: claude dictation if present, else the browser's speech recognition */
let dict = null,
  rec = null,
  listening = false,
  vBase = "",
  viaVoice = false;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function micState(on) {
  listening = on;
  $("#mic").classList.toggle("on", on);
}
function micDone() {
  micState(false);
  const v = $("#q").value.trim();
  if (viaVoice && v) {
    $("#q").value = "";
    viaVoice = false;
    silentRounds = 0;
    ask(v);
    return;
  }
  viaVoice = false;
  if (vaOn && !busy) {
    // heard nothing: retry once or twice, then switch off politely
    if (++silentRounds < 3) {
      setTimeout(() => {
        if (vaOn && !busy) {
          setVA("listen");
          startListening();
        }
      }, 400);
    } else {
      stopVA();
      $("#voiceMsg").textContent = "I didn't hear anything, so I stopped listening. Tap the mic to start again.";
    }
  }
}
function startListening() {
  const vm = $("#voiceMsg");
  vm.textContent = "";
  vBase = "";
  $("#q").value = "";
  viaVoice = true;
  const fail = (m) => {
    micState(false);
    viaVoice = false;
    vm.textContent = m;
    if (vaOn) stopVA();
  };
  if (dict) {
    dict
      .start()
      .catch((e) =>
        fail(
          e && e.code === "not_granted"
            ? "Microphone not allowed. You can type instead."
            : "Voice input unavailable. You can type instead."
        )
      );
    return;
  }
  if (SR) {
    try {
      rec = new SR();
      rec.lang = LANGS[LANG][1];
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (ev) => {
        let s = "";
        for (const r of ev.results) s += r[0].transcript;
        $("#q").value = s;
      };
      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        fail("Voice error: " + ev.error + ". You can type instead.");
      };
      rec.onend = micDone;
      rec.start();
      micState(true);
    } catch (e) {
      fail("Voice input unavailable.");
    }
    return;
  }
  fail("Voice input isn't supported in this browser. Try Chrome or Edge.");
}
$("#mic").addEventListener("click", () => {
  if (listening) {
    try {
      dict ? dict.stop() : rec && rec.stop();
    } catch (e) {}
    return;
  }
  startListening();
});
async function backendSample(input, opts) {
  opts = opts || {};
  const messages = typeof input === "string" ? [{ role: "user", content: input }] : input;
  const r = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages, tools: !!opts.tools, lang: LANG, mode: opts.mode })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw { code: r.status === 429 ? "rate_limited" : "error", message: j.detail || j.error || "AI error" };
  if (opts.onText) opts.onText({ text: j.text, delta: j.text });
  return { text: j.text, truncated: false };
}
async function initCaps() {
  if (!hasClaude) {
    try {
      const r = await fetch("/api/chat");
      const j = await r.json();
      if (j && j.ai) sample = backendSample;
    } catch (e) {}
    setAiNote = () => {
      $("#aiNote").textContent = sample ? t("ai_note") : t("ai_off");
    };
    setAiNote();
    xlate();
    return;
  }
  try {
    sample = await claude.use("sample");
  } catch (e) {
    sample = null;
  }
  $("#aiNote").textContent = sample
    ? "Ask anything about smog, masks, purifiers, schools or routines, by typing or by voice. Answers use your profile and the live forecast."
    : "AI chat isn't enabled in this view, so I'm answering from built-in guidance.";
  try {
    dict = await claude.use("dictation");
    if (dict) {
      dict.onPartial(({ text }) => {
        $("#q").value = (vBase + " " + text).trim();
      });
      dict.onFinal(({ text }) => {
        vBase = (vBase + " " + text).trim();
        $("#q").value = vBase;
      });
      dict.onState(({ state }) => {
        if (state === "listening") micState(true);
        else if (state === "idle") micDone();
      });
    }
  } catch (e) {
    dict = null;
  }
  xlate();
}
