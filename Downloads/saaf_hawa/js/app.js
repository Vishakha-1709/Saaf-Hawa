"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=t=>String(t).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const hasClaude=typeof claude!=="undefined"&&claude&&typeof claude.use==="function";

/* ================= shared logic (lib/airquality.js) ================= */
const {BANDS,bandIdx,aqiFrom,pm25,CIG,MASK,exposure,CO2,ventilation,normC,cityCandidates}=AirQ;
const ENG_BANDS=AirQ.BAND_NAMES;

let LANG="en";
const t=(k,v)=>{const r=TR[k];let s=r?(r[LANG]||r.en):k;if(v)for(const x in v)s=s.replace("{"+x+"}",v[x]);return s;};
const bandName=i=>t("b"+i);
function applyStatic(){
 $$("[data-i]").forEach(e=>e.textContent=t(e.dataset.i));
 $$("[data-al]").forEach(e=>e.setAttribute("aria-label",t(e.dataset.al)));
 document.documentElement.lang=LANG;
 $$("[data-ph]").forEach(e=>e.placeholder=t(e.dataset.ph));
 document.documentElement.lang=LANG;
}


/* ================= state ================= */
const PRESETS=[["Delhi",28.6139,77.209,320],["Lucknow",26.8467,80.9462,280],["Kanpur",26.4499,80.3319,290],["Patna",25.5941,85.1376,270],["Kolkata",22.5726,88.3639,200],["Mumbai",19.076,72.8777,150],["Ahmedabad",23.0225,72.5714,170],["Pune",18.5204,73.8567,130],["Jaipur",26.9124,75.7873,230],["Bengaluru",12.9716,77.5946,90],["Chennai",13.0827,80.2707,100],["Hyderabad",17.385,78.4867,130],["Lahore",31.5204,74.3587,300],["Dhaka",23.8103,90.4125,250]];
const DEF={city:"Delhi",country:"India",lat:28.6139,lon:77.209,aqi:320,manual:false,kids:false,elderly:false,resp:false,preg:false,commute:"two",km:8,days:5,out:2,cook:"lpg",heat:"layers",pur:"no",lang:"en"};
let S={...DEF};
const ld=(k,d)=>{try{const j=localStorage.getItem(k);return j?JSON.parse(j):d;}catch(e){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
S={...DEF,...ld("saafsaans",{})};LANG=LANGS[S.lang]?S.lang:"en";
const save=()=>{S.lang=LANG;sv("saafsaans",S);};
let LIVE=null,liveState="idle"; // idle|loading|ok|fail
let W={mask:"n95",closed:true,pur:false,out:1},wInit=false;

function ctx(){
 const sens=S.kids||S.elderly||S.resp||S.preg;
 const bi=bandIdx(S.aqi),ei=Math.min(5,bi+(sens?1:0));
 const C=(LIVE&&!S.manual&&LIVE.pm25!=null)?LIVE.pm25:pm25(S.aqi);
 return{sens,bi,ei,b:BANDS[bi],C};
}
function planScenario(c){const caps=[99,99,3,1.5,1,.5];return{out:Math.min(S.out,caps[c.ei]),mask:c.ei>=3?"n95":"none",closed:c.ei>=3,pur:S.pur==="yes"};}
const baseScenario=()=>({out:S.out,mask:"none",closed:false,pur:S.pur==="yes"});

/* ================= live data ================= */
const GEO="https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=";
const AQURL="https://air-quality-api.open-meteo.com/v1/air-quality?current=pm2_5,pm10&hourly=pm2_5,pm10&forecast_days=3&timezone=auto";
async function jget(url){const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw new Error("http "+r.status);return await r.json();}finally{clearTimeout(to);}}
const WXURL="https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,wind_speed_10m&hourly=boundary_layer_height&forecast_days=2&timezone=auto";
async function loadAir(lat,lon){
 const [j,wx]=await Promise.all([jget(`${AQURL}&latitude=${lat}&longitude=${lon}`),jget(`${WXURL}&latitude=${lat}&longitude=${lon}`).catch(()=>null)]);
 const ct=j.current.time,H=j.hourly;
 let i0=H.time.indexOf(ct.slice(0,13)+":00");if(i0<0)i0=Math.max(0,H.time.findIndex(x=>x>=ct));
 const hrs=[];for(let i=i0;i<Math.min(H.time.length,i0+48);i++){const a=aqiFrom(H.pm2_5[i],H.pm10[i]);if(a!=null)hrs.push({t:H.time[i],aqi:a});}
 const a=aqiFrom(j.current.pm2_5,j.current.pm10);
 if(a==null)throw new Error("no data");
 const out={pm25:j.current.pm2_5,pm10:j.current.pm10,aqi:a,time:ct,hrs,wx:null};
 if(wx&&wx.current){
  const k=wx.hourly.time.indexOf(wx.current.time.slice(0,13)+":00");
  const blh=k>=0?wx.hourly.boundary_layer_height[k]:null,wind=wx.current.wind_speed_10m;
  const vent=ventilation(blh,wind);
  out.wx={temp:wx.current.temperature_2m,rh:wx.current.relative_humidity_2m,wind,blh,vi:vent.vi,verdict:vent.verdict};
 }
 return out;
}
async function fetchLive(){
 if(S.lat==null)return;
 liveState="loading";renderLive();
 try{
  LIVE=await loadAir(S.lat,S.lon);liveState="ok";
  if(!S.manual){S.aqi=LIVE.aqi;$("#aqi").value=S.aqi;}
 }catch(e){
  LIVE=null;liveState="fail";
  const p=PRESETS.find(x=>x[0]===S.city);
  if(p&&!S.manual){S.aqi=p[3];$("#aqi").value=S.aqi;}
 }
 save();renderLive();renderAll();
}
function atmosSentence(w0){
 const w=w0||(LIVE&&LIVE.wx);if(!w||!w.verdict)return"";
 const m=Math.round(w.blh),wd=Math.round(w.wind),tp=Math.round(w.temp);
 if(w.verdict==="trapped")return `Right now the air is not mixing: the mixing layer is only about ${m} m deep and the wind is about ${wd} km/h, at ${tp}°C. Smoke and exhaust stay trapped near the ground, like a lid on a pot, so pollution builds up.`;
 if(w.verdict==="fair")return `Mixing is limited: the mixing layer is about ${m} m deep with wind around ${wd} km/h (${tp}°C). Pollution disperses slowly, so local sources still matter.`;
 return `The atmosphere is ventilating well: the mixing layer is about ${m} m deep with wind around ${wd} km/h (${tp}°C). Pollution is being diluted and carried away.`;
}
function renderLive(){
 const el=$("#liveStatus");
 if(liveState==="loading")el.textContent=t("loading");
 else if(liveState==="ok")el.textContent=t("live_ok",{t:LIVE.time.slice(11,16)});
 else if(liveState==="fail")el.textContent=t("live_fail");
 else el.textContent="";
 $("#cityNow").innerHTML=`📍 <b>${esc(S.city)}</b>${S.country?", "+esc(S.country):""}`;
}
async function searchCity(q){
 const box=$("#cres");box.innerHTML="";
 q=q.trim();if(!q)return;
 try{
  const j=await jget(GEO+encodeURIComponent(q));
  const rs=j.results||[];
  if(!rs.length){box.innerHTML=`<div class="small">No match. Try another spelling.</div>`;}
  rs.forEach(r=>{const b=document.createElement("button");b.type="button";b.textContent=[r.name,r.admin1,r.country].filter(Boolean).join(", ");b.onclick=()=>pickCity(r.name,r.country||"",r.latitude,r.longitude);box.appendChild(b);});
 }catch(e){
  const b=document.createElement("button");b.type="button";b.textContent=`Use “${q}” as my city (enter AQI manually)`;
  b.onclick=()=>{pickCity(q,"",null,null);S.manual=true;$("#manual").checked=true;save();};
  box.innerHTML=`<div class="small">City lookup isn't reachable from here.</div>`;box.appendChild(b);
 }
}
function pickCity(name,country,lat,lon){
 S.city=name;S.country=country;S.lat=lat;S.lon=lon;LIVE=null;$("#cres").innerHTML="";$("#cq").value="";
 if(lat==null){liveState="fail";save();renderLive();renderAll();}else{S.manual=false;$("#manual").checked=false;fetchLive();}
}
function buildPresets(){
 $("#presets").innerHTML="";
 PRESETS.forEach(p=>{const b=document.createElement("button");b.type="button";b.textContent=p[0];b.onclick=()=>pickCity(p[0],p[0]==="Lahore"?"Pakistan":p[0]==="Dhaka"?"Bangladesh":"India",p[1],p[2]);$("#presets").appendChild(b);});
}

/* ================= content builders ================= */
function item(title,why,imp){return `<div class="item"><b class="tx">${esc(title)}</b>${imp?`<span class="tag t-${imp}">${esc(t("tag_"+imp))}</span>`:""}${why?`<span class="why"><i>${esc(t("why"))}</i> <span class="tx">${esc(why)}</span></span>`:""}</div>`;}
const blk=(title,sub,items)=>`<div class="blk"><h3>${esc(title)} <span>${sub}</span></h3>${items.join("")}</div>`;

function dayBlocks(c){
 const e=c.ei,mode=S.commute,mor=[],mid=[],eve=[],nig=[];
 if(e>=3)mor.push(item("Do exercise and school assembly indoors today","Cold, still air traps smoke and vehicle exhaust near the ground, so early morning is often the worst of the day. Heavy breathing pulls more particles deep into the lungs.","High"));
 else if(e===2)mor.push(item("Keep morning workouts light, or shift them to late morning","Moderate air is fine for most people, but the early haze is usually thicker than the afternoon reading.","Medium"));
 else mor.push(item("Normal outdoor routine is fine","Air is within a comfortable range, so the benefits of activity outweigh the risk.",""));
 if(mode==="wfh")mor.push(item("Stay in. You already skip the commute exposure","Fewer minutes next to traffic means fewer of the highest-concentration breaths.","High"));
 else if(e>=3&&(mode==="two"||mode==="walk"))mor.push(item("Wear a well-fitted N95/FFP2 for the ride or walk","You are in the traffic plume with no barrier. A fitted N95 can cut particles you breathe in by roughly 70% in real use, but cloth or loose masks do little.","High"));
 else if(e>=3&&(mode==="bus"||mode==="metro"))mor.push(item("Carry an N95 for platforms and bus stops","Waiting at roadside stops is where most of your exposure on public transport comes from.","Medium"));
 else if(e>=3&&(mode==="car"||mode==="carpool"))mor.push(item("Windows up, AC on recirculate, and check the cabin filter","Cabin air filters trap a good share of particles only when they are clean and the vent is on recirculate.","Medium"));
 if(e<=3)mid.push(item("Air the house for 10–15 min around 1–4 pm","Midday sun lifts the haze a little, so this is the least-bad time to swap stale indoor air.","Medium"));
 else mid.push(item("Keep windows shut all day. Run errands in this window only if essential","Even the best hour is still above safe levels, and indoor air leaks outward fast if windows are opened.","High"));
 if(S.kids)mid.push(item(e>=3?"Move children's playtime indoors":"Outdoor play is okay in short bursts",e>=3?"Children breathe faster for their size and their lungs are still developing, so the same air does more damage.":"Watch for coughing or wheeze and bring them in if it starts.",e>=3?"High":""));
 if(S.elderly||S.resp)mid.push(item("Keep rescue inhalers and prescribed medicines within reach","Smog days are when flare-ups happen. Check with your doctor on a written action plan.","High"));
 eve.push(item(e>=2?"Skip the evening walk. Pollution rises again at dusk":"A short evening walk is fine","Temperatures drop, the air layer gets shallower and rush-hour traffic adds exhaust at the same time.",e>=3?"High":"Medium"));
 if(S.cook==="bio")eve.push(item("Cook outdoors or with a hood or open vent, and keep kids away","Burning solid fuel indoors makes PM2.5 inside the home often higher than outside. This is one of the biggest controllable sources.","High"));
 else eve.push(item("Switch on the chimney or exhaust fan while cooking, and for 10 min after","Frying and high-heat tadka release fine particles and NO₂ that otherwise linger in the home.","Medium"));
 if(S.heat==="burn")eve.push(item("Replace the bonfire with layers, a hot-water bottle or an electric heater","Burning wood or waste puts out far more smoke per unit of heat than any other source in your day, and your own street breathes it.","High"));
 nig.push(item(S.pur==="yes"?"Run the purifier in the bedroom with doors shut":"Make the bedroom your clean room: doors shut, gaps sealed","You spend about eight hours there. Lowering particles in that one room cuts a large share of your daily dose.","High"));
 nig.push(item("Change clothes and wash face and hands when you come home","Fine soot rides in on hair and clothes and gets released inside.","Low"));
 return blk(t("morning"),"6–10",mor)+blk(t("midday"),"11–16",mid)+blk(t("evening"),"16–21",eve)+blk(t("night"),"21+",nig);
}
function bars(rows){const max=Math.max(...rows.map(r=>r.v),1);
 return `<div class="bars">`+rows.map(r=>`<div class="bar"><div class="nm">${r.n}</div><div class="tr"><div class="fl" style="width:${Math.max(2,r.v/max*100)}%;background:${r.c}"></div></div><div class="v"><b>${r.v.toFixed(1)}</b> cig-eq</div></div>`).join("")+`</div>`;}

const hr12=h=>{h=+h;return (h%12||12)+(h<12?" am":" pm");};
function forecastCard(){
 if(!LIVE||!LIVE.hrs.length)return"";
 const H=LIVE.hrs,mx=Math.max(...H.map(x=>x.aqi),100),w=480,hh=110,bw=w/H.length;
 let svg=`<svg viewBox="0 0 ${w} ${hh+22}" role="img" aria-label="AQI forecast">`;
 H.forEach((x,i)=>{const h=Math.max(2,x.aqi/mx*hh);svg+=`<rect x="${(i*bw+1).toFixed(1)}" y="${(hh-h).toFixed(1)}" width="${(bw-2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${BANDS[bandIdx(x.aqi)].c}"><title>${x.t.slice(5,10)} ${x.t.slice(11,16)} · AQI ${x.aqi}</title></rect>`;
  const hr=+x.t.slice(11,13);if(hr%6===0)svg+=`<text x="${(i*bw).toFixed(1)}" y="${hh+14}" font-size="9" fill="#5d6b70">${hr===0?x.t.slice(8,10)+"/"+x.t.slice(5,7):hr12(hr)}</text>`;});
 svg+=`</svg>`;
 const days={};H.forEach(x=>{(days[x.t.slice(0,10)]=days[x.t.slice(0,10)]||[]).push(x);});
 const keys=Object.keys(days).slice(0,2);
 const lines=keys.map((k,i)=>{const d=days[k],day=d.filter(x=>+x.t.slice(11,13)>=7&&+x.t.slice(11,13)<=19),pool=day.length?day:d;
  const bestH=pool.reduce((a,b)=>b.aqi<a.aqi?b:a),worstH=d.reduce((a,b)=>b.aqi>a.aqi?b:a);
  return `<div><b>${esc(t(i===0?"today_l":"tom_l"))}:</b> ${esc(t("best"))} ≈ <b>${hr12(+bestH.t.slice(11,13))}</b> (AQI ${bestH.aqi}) · ${esc(t("worst"))} ≈ <b>${hr12(+worstH.t.slice(11,13))}</b> (AQI ${worstH.aqi})</div>`;}).join("");
 return `<div class="card fc"><h2>${esc(t("fc_title"))}</h2>${svg}${lines}</div>`;
}

function atmosCard(){
 const w=LIVE&&LIVE.wx;if(!w)return"";
 const col={trapped:"#d6372c",fair:"#d99a0b",clear:"#2e9e5b"}[w.verdict]||"#888";
 const lab={trapped:"Trapped",fair:"Limited mixing",clear:"Ventilating"}[w.verdict]||"";
 return `<div class="card"><h2 class="tx">The atmosphere right now</h2>
  <div class="row" style="flex-wrap:wrap;gap:14px;margin-bottom:8px">
   <div><div class="small">🌡️ Temp</div><b>${Math.round(w.temp)}°C</b></div>
   <div><div class="small">💧 Humidity</div><b>${Math.round(w.rh)}%</b></div>
   <div><div class="small">🌬️ Wind</div><b>${Math.round(w.wind)} km/h</b></div>
   <div><div class="small">☁️ Mixing height</div><b>${Math.round(w.blh)} m</b></div>
   <div><div class="small">Dispersion</div><b style="color:${col}">${lab}</b></div></div>
  <div class="tx">${esc(atmosSentence())}</div>
  <div class="small tx" style="margin-top:6px">Mixing height is how high pollution can spread upward. On cold, still winter days it collapses to a few hundred metres, the main reason smog is worst in the morning and at night. Ventilation index = mixing height × wind speed (rule of thumb: under 2000 m²/s is poor).</div></div>`;
}
function renderToday(c){
 const base=exposure(c.C,baseScenario()),plan=exposure(c.C,planScenario(c));
 const red=base>0?Math.round((1-plan/base)*100):0;
 $("#p-today").innerHTML=
  (c.sens&&c.ei!==c.bi?`<div class="note tx">Because someone in your household is more sensitive, advice is applied one level stricter than today's official band.</div>`:"")+
  `<div class="note"><b>${esc(t("h"+c.ei))}</b></div>`+
  atmosCard()+forecastCard()+
  `<div class="card"><h2>${esc(t("impact_title"))}</h2>
    ${bars([{n:esc(t("usual")),v:base/CIG,c:BANDS[c.bi].c},{n:esc(t("withplan")),v:plan/CIG,c:"#1f6f6b"}])}
    <div>${esc(t("cut",{n:"§"})).replace("§",`<span class="big2">${red}%</span>`)}</div>
    <div class="small tx" style="margin-top:6px">Outside air ≈ ${Math.round(c.C)} µg/m³ PM2.5, equal to roughly ${(c.C/CIG).toFixed(1)} cigarettes a day if you breathed it for 24 h (rule of thumb: 22 µg/m³ ≈ 1 cigarette). The model uses your hours outdoors, how leaky the house is, mask fit and purifier.</div>
    <div class="small" style="margin-top:6px"><a href="#" data-go="whatif">${esc(t("tab_whatif"))} →</a></div></div>`+
  `<div class="blocks">${dayBlocks(c)}</div>`;
}

function renderIndoor(c){
 const has=S.pur==="yes",it=[];
 if(has)it.push(item("Run your purifier continuously on low in the bedroom, and move it to the living room by day","Particles keep arriving through gaps, so a purifier only helps while it is running. Low and steady is quieter and cheaper than bursts on high. Keep it a metre from walls and replace the filter on schedule.","High"));
 else{
  it.push(item("Buy a HEPA purifier sized to the room","Look for a clean-air delivery rate (CADR) of about two-thirds of the floor area in sq ft. Start with the bedroom. This is the single most effective indoor step.","High"));
  it.push(item("Or build a DIY box-fan filter (Corsi-Rosenthal cube)","A box fan with four MERV-13 style filters taped into a cube removes particles about as well as many commercial units, at a fraction of the price. Fan on, filters facing out.","High"));
 }
 it.push(item("Seal gaps: draught strips on doors and windows, a rolled towel under the bedroom door","Smog leaks in through every crack. Slowing air exchange keeps outdoor particles out for longer, especially at night.","Medium"));
 it.push(item(c.ei>=4?"Do not open windows today":"Ventilate in short bursts at midday, not in the morning or night","Open windows during the haze peak let in outdoor-level PM2.5 within minutes.","Medium"));
 it.push(item("Damp-mop and wet-wipe instead of dry sweeping","Dry sweeping lifts settled dust back into the air you breathe. A vacuum without a HEPA filter does the same.","Medium"));
 it.push(item("No incense, mosquito coils, candles or indoor burning","One stick of incense or a coil can raise indoor PM2.5 to well above outdoor smog levels in a closed room.","Medium"));
 if(S.cook!=="induction")it.push(item(S.cook==="bio"?"Move off solid-fuel cooking when you can: LPG or induction":"Keep the chimney on, and consider an induction hob for daily cooking","Cooking is the largest indoor particle source in most homes; removing combustion removes the source.","High"));
 it.push(item("Take shoes off at the door and wash hair and face after being outside","Soot settles on shoes and clothes and spreads through the house.","Low"));
 it.push(item("Don't count on houseplants","Plants do not clean room air at a meaningful rate. You would need hundreds in a room to match one purifier. Enjoy them, but don't rely on them.","Myth"));
 it.push(item("Avoid \"ozone\" or ion-generating air cleaners","They can add ozone, which irritates lungs and does not remove smog particles well. Choose HEPA filtration.","Myth"));
 $("#p-indoor").innerHTML=`<div class="note tx">Winter smog is mostly PM2.5, particles small enough to cross from the lungs into the blood. Indoors, you can control the dose much more than outdoors. These are ranked by effect for your home.</div><div class="card">${it.join("")}</div>`;
}

function renderSwaps(c){
 const m=S.commute,km=S.km,d=S.days,cur=CO2[m]*km*2*d*4.3,swaps=[];
 if(m==="car")swaps.push(item("Carpool or take the metro two days a week","Fewer cars means less exhaust at the places where kids and walkers breathe. Each shared seat also cuts your own CO₂ share.","High"));
 if(m==="two"||m==="car"||m==="carpool")swaps.push(item("Turn the engine off at red lights over 30 s and keep tyres inflated","Idling puts out fuel burn with zero distance. Under-inflated tyres raise fuel use.","Low"));
 swaps.push(item("Do errands in one trip, or use delivery batching","Cold starts are the most polluting minutes of a petrol engine's trip.","Medium"));
 swaps.push(item("Compost garden waste, and never burn leaves, plastic or rubbish","Open burning produces thick toxic smoke at ground level, and it is one of the cheapest sources for a street to eliminate.","High"));
 swaps.push(item("Choose LPG, PNG or induction over wood, dung or coal","Clean fuels remove the smoke at the source, inside the home where it hurts most.","High"));
 swaps.push(item("Skip firecrackers; swap in diyas, lights or community events","Fireworks add a sharp spike of metal-laden PM on top of winter inversion nights.","Medium"));
 swaps.push(item("When replacing a vehicle, look at CNG or electric","Tailpipe particles and NOx fall sharply, and so do running costs over a few years.","Medium"));
 $("#p-swaps").innerHTML=`<div class="card"><h2 class="tx">Commute swap calculator</h2>
  <div class="row"><div><label class="tx">Switch to</label><select id="altMode">${Object.keys(CO2).filter(k=>k!==m).map(k=>`<option value="${k}" ${k===(m==="metro"?"walk":"metro")?"selected":""}>${esc(t(k))}</option>`).join("")}</select></div>
  <div><label class="tx">On how many days a week</label><input type="number" id="altDays" min="0" max="7" value="${Math.min(2,d)}"></div></div>
  <div id="altOut" style="margin-top:12px"></div>
  <div class="small tx">Estimate: about ${CO2[m].toFixed(2)} kg CO₂ per passenger-km for your current mode, 2 trips a day, 4.3 weeks a month. Real figures vary by vehicle and load.</div></div>
  <div class="card">${swaps.join("")}</div>`;
 const upd=()=>{const a=$("#altMode").value,n=Math.min(d,Math.max(0,+$("#altDays").value||0)),s=(CO2[m]-CO2[a])*km*2*n*4.3;
  $("#altOut").innerHTML=cur>0?`<div>${esc(t(m))} → <b>${esc(t(a))}</b> × ${n}/wk: <span class="big2">${s>=0?"−":"+"}${Math.abs(s).toFixed(0)} kg CO₂</span> / month (now ≈ ${cur.toFixed(0)} kg)</div>`:`<div>0 kg CO₂ ✔</div>`;};
 $("#altMode").onchange=upd;$("#altDays").oninput=upd;upd();
}

function renderWhatIf(c){
 if(!wInit){const p=planScenario(c);W={out:S.out,mask:p.mask,closed:p.closed,pur:p.pur};wInit=true;}
 const base=exposure(c.C,baseScenario()),sc=exposure(c.C,W),red=Math.round((1-sc/base)*100);
 $("#p-whatif").innerHTML=`<div class="card"><h2 class="tx">Try your own combination</h2>
  <div class="row"><div><label class="tx">Hours outdoors</label><input type="range" id="wOut" min="0" max="8" step="0.5" value="${W.out}"><div class="small"><b id="wOutV">${W.out}</b> h</div></div>
  <div><label class="tx">Mask outdoors</label><select id="wMask"><option value="none">—</option><option value="surg">Surgical / cloth</option><option value="n95">N95 / FFP2 (fitted)</option></select></div></div>
  <label class="chk"><input type="checkbox" id="wClosed" ${W.closed?"checked":""}> <span class="tx">Keep windows closed at home</span></label>
  <label class="chk"><input type="checkbox" id="wPur" ${W.pur?"checked":""}> <span class="tx">Run a HEPA purifier (or DIY box-fan filter)</span></label>
  ${bars([{n:esc(t("usual")),v:base/CIG,c:BANDS[c.bi].c},{n:"✔",v:sc/CIG,c:"#1f6f6b"}])}
  <div>${red>=0?"−":"+"}<span class="big2">${Math.abs(red)}%</span></div>
  <div class="small tx" style="margin-top:8px">Assumptions (rough): closed windows let in ~50% of outdoor PM2.5, open ~80%; a purifier cuts the remainder by ~60%; a surgical or cloth mask passes ~75%; a fitted N95 passes ~30% in real-world use (5% on a perfect fit); 1 cigarette-equivalent = 22 µg/m³ for 24 h.</div></div>`;
 $("#wMask").value=W.mask;
 const upd=()=>{W={out:+$("#wOut").value,mask:$("#wMask").value,closed:$("#wClosed").checked,pur:$("#wPur").checked};renderWhatIf(ctx());xlate();};
 ["#wOut","#wMask","#wClosed","#wPur"].forEach(s=>$(s).onchange=upd);
 $("#wOut").oninput=e=>{$("#wOutV").textContent=e.target.value;};
}

/* ---------- community layer ---------- */
const PLEDGES=["No burning of leaves, waste or wood, and I will speak up if I see it","Carpool, metro or bus at least 2 days a week","Switch off engines at red lights and school gates","Move kids' play and PE indoors when AQI is above 200","Wear a fitted N95, not cloth, outdoors on bad-air days","No firecrackers, incense or coils indoors","Check on an elderly neighbour on Poor-or-worse days","Share the daily AQI in my building or school group"];
const RTYPES={waste:["open burning of waste or leaves","कचरा/पत्ते खुले में जलाना"],dust:["construction dust without water sprinkling or covering","निर्माण स्थल की धूल (बिना पानी छिड़काव/ढकाव)"],idle:["idling or smoky vehicles","वाहनों का लगातार चालू रहना / धुआँ छोड़ते वाहन"],ind:["industrial or brick-kiln smoke","फैक्ट्री या ईंट-भट्ठे का धुआँ"],oth:["a local pollution source","स्थानीय प्रदूषण स्रोत"]};
let pledges=ld("ss_pledges",[]),rooms=ld("ss_rooms",[]);
function ta(id,text){return `<textarea id="${id}" readonly>${esc(text)}</textarea><div style="margin:6px 0 10px"><button class="sec" data-copy="${id}">Copy</button></div>`;}
function reportText(){
 const g=id=>($("#"+id)?$("#"+id).value:"")||"";
 const type=g("rType")||"waste",hi=g("rLang")==="hi",c=ctx(),place=g("rPlace")||"[location]",det=g("rDet"),now=new Date().toLocaleString();
 if(hi)return `सेवा में,\nक्षेत्रीय अधिकारी / नगर आयुक्त,\n${S.city}\n\nविषय: ${RTYPES[type][1]} की शिकायत\n\nमैं ${now} को ${place} पर ${RTYPES[type][1]} की सूचना देना चाहता/चाहती हूँ। ${det}\n${S.city} में अभी वायु गुणवत्ता ${S.aqi} (${bandName(c.bi)}) है, जिससे बच्चों और बुज़ुर्गों सहित निवासियों को परेशानी हो रही है। कृपया कार्रवाई करें और सूचित करें।\n\nनाम / संपर्क: ______\n[स्थान और समय के साथ फोटो/वीडियो संलग्न करें]`;
 return `To,\nThe Regional Officer / Municipal Commissioner,\n${S.city}\n\nSubject: Complaint regarding ${RTYPES[type][0]}\n\nI wish to report ${RTYPES[type][0]} at ${place} on ${now}. ${det}\nAir quality in ${S.city} is currently AQI ${S.aqi} (${BANDS[c.bi]?bandName(c.bi):""}). This affects residents including children and elderly people. Kindly take action and confirm.\n\nName / contact: ______\n[Attach a photo or video with location and time]`;
}
function schoolPolicy(){
 return `AIR-QUALITY POLICY (suggested template, adapt with your school and a doctor)\n\nAQI up to 100: normal activities.\nAQI 101–200: no heavy or long outdoor exertion for students with asthma; shorten outdoor sports.\nAQI 201–300: PE, sports and assembly move indoors; outdoor break limited to 10 minutes; N95 offered for staff on duty at the gate.\nAQI 301–400: all outdoor activity stops; windows closed; purifiers or filtered rooms in use; parents of sensitive children informed.\nAQI above 400: consider remote learning or early closure; only essential staff on site.\n\nAQI is read each morning at 7:00 from the official monitor nearest to the school and posted at the gate and in the parents' group.\nBus and drop-off: engines off while waiting; encourage carpools and walking buses on low-AQI days.`;
}
function parentMsg(){const c=ctx();const act=["Normal day.","Sensitive children should take it easy outdoors.","Keep outdoor play short and light today.","Outdoor activity is cancelled; indoor PE only. Please send an N95 for children who must walk.","No outdoor activity today. Please keep children indoors after school.","Severe air today. Outdoor activity stopped; please keep children home if they have breathing problems."][c.bi];
 return `Air alert for ${S.city}: AQI ${S.aqi} (${bandName(c.bi)}) today. ${act} Tips: windows closed, purifier on if you have one, wet-mop rather than sweep. Please share with other parents.`;}
function renderCommunity(c){
 const done=pledges.length;
 $("#p-community").innerHTML=
 `<div class="note tx">Air is shared. One household can cut its own dose, but streets and schools change everyone's.</div>
  <div class="card"><h2 class="tx">Neighbourhood pledge board</h2>
   ${PLEDGES.map((p,i)=>`<label class="chk"><input type="checkbox" data-p="${i}" ${pledges.includes(i)?"checked":""}><span class="tx">${esc(p)}</span></label>`).join("")}
   <div style="margin:8px 0"><b>${done}/${PLEDGES.length}</b> <span class="small tx">pledges taken</span></div>
   <div class="bar"><div class="tr"><div class="fl" style="width:${done/PLEDGES.length*100}%;background:#1f6f6b"></div></div></div>
   ${ta("shareTxt",`I've taken ${done} clean-air pledges for ${S.city}. Today's AQI is ${S.aqi}. Join me and share the daily AQI in our building/school group.`)}
   <div class="small tx">Pledges are stored on this device. A street-wide leaderboard needs a shared backend, which is a natural next step.</div></div>
  <div class="card"><h2 class="tx">Report a pollution source</h2>
   <div class="row"><div><label class="tx">What did you see?</label><select id="rType"><option value="waste">Burning of waste / leaves</option><option value="dust">Construction dust</option><option value="idle">Idling / smoky vehicles</option><option value="ind">Factory or brick-kiln smoke</option><option value="oth">Other</option></select></div>
   <div><label class="tx">Draft language</label><select id="rLang"><option value="en">English</option><option value="hi">हिन्दी</option></select></div></div>
   <label class="tx">Where (street / landmark)</label><input type="text" id="rPlace">
   <label class="tx">Details (optional)</label><input type="text" id="rDet">
   <div id="rOut" style="margin-top:10px"></div>
   <div class="small tx">Send it to your state or city pollution control board, your municipal helpline or complaint app, or the CPCB SAMEER app (India). Attach a time-stamped photo.</div></div>
  <div class="card"><h2 class="tx">Clean-air rooms near you</h2>
   <div class="small tx">Add places where vulnerable neighbours can spend smoggy days: a library, clinic, community hall or mall with filtered or air-conditioned space.</div>
   <div class="row" style="margin-top:6px"><input type="text" id="rmName" placeholder="Place name" style="flex:2"><select id="rmType" style="flex:1"><option>Library</option><option>Clinic</option><option>Community hall</option><option>Mall / cinema</option><option>Other</option></select></div>
   <input type="text" id="rmNote" placeholder="Hours, purifier or AC, who can come" style="margin-top:6px"><div style="margin-top:6px"><button class="pri" id="rmAdd">+</button></div>
   <div id="rmList"></div></div>
  <div class="card"><h2 class="tx">School and RWA toolkit</h2>
   <b class="tx">AQI policy</b>${ta("polTxt",schoolPolicy())}
   <b class="tx">Parent alert for today</b>${ta("parTxt",parentMsg())}</div>`;
 const upRep=()=>{$("#rOut").innerHTML=ta("repTxt",reportText());};upRep();
 ["#rType","#rLang","#rPlace","#rDet"].forEach(s=>$(s).addEventListener("input",upRep));
 $$("[data-p]").forEach(cb=>cb.onchange=()=>{const i=+cb.dataset.p;pledges=cb.checked?[...new Set([...pledges,i])]:pledges.filter(x=>x!==i);sv("ss_pledges",pledges);renderCommunity(ctx());xlate();});
 const rl=()=>{$("#rmList").innerHTML=rooms.map((r,i)=>`<div class="room"><div><b>${esc(r.n)}</b> · ${esc(r.t)}<div class="small">${esc(r.o)}</div></div><button class="sec" data-rm="${i}">✕</button></div>`).join("");$$("[data-rm]").forEach(b=>b.onclick=()=>{rooms.splice(+b.dataset.rm,1);sv("ss_rooms",rooms);rl();});};rl();
 $("#rmAdd").onclick=()=>{const n=$("#rmName").value.trim();if(!n)return;rooms.push({n,t:$("#rmType").value,o:$("#rmNote").value.trim()});sv("ss_rooms",rooms);$("#rmName").value=$("#rmNote").value="";rl();};
}
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-copy]");if(!b)return;
 const ta_=document.getElementById(b.dataset.copy);ta_.select();
 try{await navigator.clipboard.writeText(ta_.value);b.textContent="✔";}catch(err){try{document.execCommand("copy");b.textContent="✔";}catch(e2){b.textContent="Ctrl+C";}}
 setTimeout(()=>b.textContent="Copy",1500);
});

/* ---------- hero / render ---------- */
function renderHero(c){
 const h=$("#hero");h.style.background=c.b.hc;
 const src=(LIVE&&!S.manual)?"LIVE":(S.manual?"MANUAL":"EST.");
 h.innerHTML=`<div class="big">${S.aqi}</div><div><div class="lab">${esc(bandName(c.bi))}<span class="badge">${src}</span></div><small>AQI · ${esc(S.city)}${S.country?", "+esc(S.country):""} · PM2.5 ≈ ${Math.round(c.C)} µg/m³${LIVE&&!S.manual&&LIVE.pm10!=null?" · PM10 ≈ "+Math.round(LIVE.pm10):""}</small></div>`;
 document.documentElement.style.setProperty("--band",c.b.hc);
}
function renderAll(){
 const c=ctx();renderHero(c);renderToday(c);renderIndoor(c);renderSwaps(c);renderWhatIf(c);renderCommunity(c);
 $("#aqiVal").textContent=S.aqi;$("#outVal").textContent=S.out+" h";renderLive();
 if(typeof setGreeting==="function")setGreeting();
 xlate();
}

/* ---------- form wiring ---------- */
function fillForm(){["aqi","commute","km","days","out","cook","heat","pur"].forEach(k=>$("#"+k).value=S[k]);["kids","elderly","resp","preg","manual"].forEach(k=>$("#"+k).checked=!!S[k]);}
function readForm(){["commute","cook","heat","pur"].forEach(k=>S[k]=$("#"+k).value);["aqi","km","days","out"].forEach(k=>S[k]=Math.max(0,+$("#"+k).value||0));["kids","elderly","resp","preg","manual"].forEach(k=>S[k]=$("#"+k).checked);S.days=Math.min(7,S.days);}
$("#profile").addEventListener("input",e=>{
 if(e.target.id==="cq")return;
 if(e.target.id==="aqi"){$("#manual").checked=true;}
 readForm();save();wInit=false;renderAll();});
$("#profile").addEventListener("change",e=>{
 if(e.target.id==="manual"&&!e.target.checked&&LIVE){S.aqi=LIVE.aqi;$("#aqi").value=S.aqi;}
 if(e.target.id==="cq")return;
 readForm();save();wInit=false;renderAll();});
$("#cityForm").addEventListener("submit",e=>{e.preventDefault();searchCity($("#cq").value);});
async function nameFor(lat,lon){
 try{const j=await jget(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
  return{name:j.city||j.locality||j.principalSubdivision||"My location",country:j.countryName||""};}catch(e){return{name:"My location",country:""};}
}
$("#locBtn").addEventListener("click",()=>{
 const box=$("#cres");
 if(!navigator.geolocation){box.innerHTML=`<div class="small">Location isn't available in this browser. Type your city instead.</div>`;return;}
 box.innerHTML=`<div class="small">Asking your browser for your location… click <b>Allow</b> if it asks.</div>`;
 navigator.geolocation.getCurrentPosition(async p=>{
  const lat=+p.coords.latitude.toFixed(3),lon=+p.coords.longitude.toFixed(3),n=await nameFor(lat,lon);
  pickCity(n.name,n.country,lat,lon);
  if(p.coords.accuracy>5000)box.innerHTML=`<div class="small">Your device only gave an approximate location (about ${Math.round(p.coords.accuracy/1000)} km), so it may be a nearby city. If it is wrong, type your city in the box above.</div>`;
 },err=>{
  box.innerHTML=err&&err.code===1
   ?`<div class="small">Location is blocked. Click the lock icon left of the address bar, set <b>Location</b> to <b>Allow</b>, reload, and try again. Or type your city above.</div>`
   :`<div class="small">Couldn't get your location (${esc((err&&err.message)||"unavailable")}). Type your city above instead.</div>`;
 },{timeout:12000,enableHighAccuracy:true,maximumAge:60000});
});

/* ---------- tabs ---------- */
function go(x,focus){$$("#tabs button").forEach(b=>{const on=b.dataset.t===x;b.classList.toggle("on",on);b.setAttribute("aria-selected",on);b.tabIndex=on?0:-1;if(on&&focus)b.focus();});$$(".panel").forEach(p=>p.classList.toggle("on",p.id==="p-"+x));}
$("#tabs").addEventListener("keydown",e=>{
 const bs=$$("#tabs button"),i=bs.findIndex(b=>b.classList.contains("on"));let n=-1;
 if(e.key==="ArrowRight")n=(i+1)%bs.length;else if(e.key==="ArrowLeft")n=(i-1+bs.length)%bs.length;else if(e.key==="Home")n=0;else if(e.key==="End")n=bs.length-1;
 if(n>=0){e.preventDefault();go(bs[n].dataset.t,true);}
});
$("#tabs").addEventListener("click",e=>{const b=e.target.closest("button");if(b)go(b.dataset.t);});
document.addEventListener("click",e=>{const a=e.target.closest("[data-go]");if(a){e.preventDefault();go(a.dataset.go);}});

/* ---------- AI translation of detail text ---------- */
let sample=null,xFailed=false;const XC=ld("ss_xc",{});let xBusy=false;
function xlate(){
 const els=$$(".tx");
 const bar=$("#xlBar");
 const need=new Set();
 els.forEach(el=>{const en=el.dataset.en||(el.dataset.en=el.textContent);
  if(LANG==="en"){el.textContent=en;return;}
  const k=LANG+"|"+en;if(XC[k])el.textContent=XC[k];else{el.textContent=en;need.add(en);}});
 if(LANG==="en"||!need.size){bar.style.display="none";return;}
 bar.style.display="block";
 if(!sample){$("#xlMsg").textContent=t("xl_none");$("#xlBtn").style.display="none";return;}
 $("#xlBtn").style.display=xFailed?"inline-block":"none";
 if(!xBusy&&!xFailed)runXl([...need]);
 else if(xFailed)$("#xlMsg").textContent=t("xl_fail");
}
async function runXl(list){
 xBusy=true;xFailed=false;$("#xlMsg").textContent=t("xl_wait");
 const lang=LANG;
 try{
  for(let i=0;i<list.length;i+=25){
   const chunk=list.slice(i,i+25);
   const r=await sample(`Translate each English string in this JSON array into ${LANGS[lang][2]}, written in its own script. Keep numbers, units, AQI, PM2.5, N95, HEPA, CO₂ and brand names unchanged. Use simple everyday wording a family would understand. Return ONLY a JSON array of strings, same length and order.\n\n${JSON.stringify(chunk)}`,{modelTier:"quick",cache:true,mode:"translate"});
   const a=r.text.indexOf("["),b=r.text.lastIndexOf("]");const arr=JSON.parse(r.text.slice(a,b+1));
   if(!Array.isArray(arr)||arr.length!==chunk.length)throw new Error("shape");
   chunk.forEach((en,j)=>{XC[lang+"|"+en]=String(arr[j]);});
   if(lang!==LANG)break;
  }
  sv("ss_xc",XC);
 }catch(e){xFailed=true;}
 xBusy=false;xlate();
}
$("#xlBtn").addEventListener("click",()=>{xFailed=false;xlate();});

/* ---------- AI chat + voice ---------- */
let history=[],busy=false,setAiNote=()=>{};
const KB=[
 [/mask|n95|ffp2|respirator/,"**Masks:** wear a well-fitted N95/FFP2/KN95 outdoors on Poor-or-worse days. It must seal around nose and cheeks (beards break the seal). Cloth and loose surgical masks block little fine smoke. For kids, use a child-size mask that fits; if none fits, keep them indoors."],
 [/diy|corsi|box fan|cheap|budget|afford/,"**DIY purifier:** tape four MERV-13 (or better) filters into a cube around a box fan, with a cardboard top. Run it in the bedroom on medium. It costs a fraction of a branded purifier and works comparably well on particles."],
 [/purifier|hepa/,"**Purifier:** pick true HEPA with a CADR of about two-thirds of the room's floor area in sq ft. Start in the bedroom, doors and windows shut, run continuously on low, replace filters on schedule. Avoid ozone/ionizer models."],
 [/plant/,"**Plants:** they don't clean room air meaningfully. A purifier does hundreds of times more."],
 [/cook|kitchen|chulha|stove/,"**Cooking:** use the chimney/exhaust fan during and 10 minutes after cooking, and avoid very high-heat frying on smog days. If you cook on wood or dung, moving to LPG or induction is the biggest single change."],
 [/school|child|kid|baby|toddler/,"**Children:** on Poor-or-worse days keep outdoor play and PE indoors, avoid busy roads, and watch for cough, wheeze or tight chest. Ask the school for an AQI policy (see the Community tab)."],
 [/walk|run|jog|exercise|workout|yoga|gym|cycle/,"**Exercise:** above about 200 AQI, move workouts indoors. Hard breathing multiplies the dose. If you must go out, choose the cleanest hour in the forecast, a park away from traffic, and low intensity."],
 [/window|vent|air out|open/,"**Ventilation:** on Poor-or-worse days keep windows shut. When AQI is Moderate or better, air out for 10–15 minutes around 1–4 pm."],
 [/incense|agarbatti|candle|coil|burn|bonfire|leaf|firecracker|cracker/,"**Burning:** avoid incense, coils, candles, bonfires and firecrackers. They produce a lot of fine smoke per minute and are among the easiest sources to remove."],
 [/car|drive|commute|metro|bus|bike|scooter|two-wheeler/,"**Commute:** in a car use recirculate mode and a fresh cabin filter. On two-wheelers or walking, an N95 is the most useful step. Where possible switch some days to metro or bus."],
 [/heat|warm|cold|blanket|heater/,"**Staying warm:** use layers, blankets and electric heaters rather than burning wood, coal or rubbish."]];
function localAnswer(q){const hit=KB.filter(k=>k[0].test(q.toLowerCase())).slice(0,2).map(k=>k[1]);const c=ctx();
 if(hit.length)return hit.join("\n\n");
 return `Today's AQI in ${S.city} is **${S.aqi} (${bandName(c.bi)})**. A good default: ${c.ei>=3?"stay mostly indoors, shut windows, run a purifier, and wear an N95 for essential trips":c.ei===2?"keep outdoor time short and light, especially for sensitive family members":"carry on as usual and keep good indoor habits"}. Ask about masks, purifiers, cooking, kids, commuting or exercise for specifics.`;}
function md(s){const lines=esc(s).split("\n");let out="",ul=false;
 for(let l of lines){l=l.replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");const m=l.match(/^\s*[-*•]\s+(.*)/);
  if(m){if(!ul){out+="<ul>";ul=true;}out+=`<li>${m[1]}</li>`;}else{if(ul){out+="</ul>";ul=false;}out+=l.trim()?`<div>${l}</div>`:`<div style="height:6px"></div>`;}}
 return out+(ul?"</ul>":"");}
let spTok=0,speaking=false;
function speak(text,cb){const my=++spTok;speaking=true;const done=()=>{if(my===spTok){speaking=false;if(cb)cb();}};
 try{if(!window.speechSynthesis){done();return;}speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(text.replace(/\*\*/g,"").replace(/^\s*[-*•]\s+/gm,"").replace(/[#_`]/g,""));
  u.lang=LANGS[LANG][1];u.onend=done;u.onerror=done;speechSynthesis.speak(u);}catch(e){done();}}
function stopSpeaking(){spTok++;speaking=false;try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}}

/* ---- hands-free voice assistant ---- */
let vaOn=false,silentRounds=0;
function setVA(state){const b=$("#vaBtn");b.className="orb"+(state?" "+state:"");
 $("#vaStat").textContent=state==="listen"?t("va_listen"):state==="think"?t("va_think"):state==="speak"?t("va_speak"):t("va_idle");}
function bestTimeLine(){
 if(!LIVE||!LIVE.hrs.length)return"";
 const H=LIVE.hrs,d=H[0].t.slice(0,10),day=H.filter(x=>x.t.slice(0,10)===d&&+x.t.slice(11,13)>=7&&+x.t.slice(11,13)<=19);
 const pool=day.length?day:H.filter(x=>+x.t.slice(11,13)>=7&&+x.t.slice(11,13)<=19);if(!pool.length)return"";
 const b=pool.reduce((a,x)=>x.aqi<a.aqi?x:a);return `${t("best")}: ${hr12(+b.t.slice(11,13))}, AQI ${b.aqi}.`;}
function intent(q){ // instant answers from live data, no AI needed
 const s=q.toLowerCase(),c=ctx();
 const head=t("va_aqi",{city:S.city,n:S.aqi,band:bandName(c.bi)});
 if(/best time|when.*(go|out|walk|run)|कब.*(बाहर|जा)|सबसे अच्छा समय|सर्वोत्तम वेळ/.test(s))return bestTimeLine()?head+" "+bestTimeLine():head+" "+t("h"+c.ei);
 if(/(why|क्यों).*(bad|high|smog|air|pollut|खराब|हवा|प्रदूषण)|atmosphere|inversion|mixing height|weather|wind|मौसम/.test(s)&&atmosSentence())return head+" "+atmosSentence();
 if(/\baqi\b|air quality|pollution|smog|हवा|प्रदूषण|एक्यूआई|एक्यू/.test(s)&&!/mask|purifier|child|kid|school|cook|window|plant/.test(s))return head+" "+t("h"+c.ei);
 if(/today|plan|what should|आज|योजना|आजचा/.test(s)&&!/mask|purifier/.test(s))return head+" "+t("h"+c.ei);
 return null;}
function startVA(){vaOn=true;silentRounds=0;setVA("listen");startListening();}
function stopVA(){vaOn=false;stopSpeaking();try{dict?dict.stop():rec&&rec.stop();}catch(e){}micState(false);viaVoice=false;setVA("");}
$("#vaBtn").addEventListener("click",()=>{
 if(!vaOn){if(!SR&&!dict){$("#voiceMsg").textContent="Voice isn't supported in this browser. Try Chrome or Edge.";return;}startVA();return;}
 if(speaking){stopSpeaking();setVA("listen");silentRounds=0;startListening();return;} // tap while speaking = interrupt and talk
 stopVA();});                                  // tap while listening or thinking = turn off
function addMsg(role,text){const d=document.createElement("div");d.className="m "+(role==="user"?"u":"a");d.innerHTML=md(text);$("#msgs").appendChild(d);$("#msgs").scrollTop=1e9;return d;}
function addSpk(el,text){if(!window.speechSynthesis)return;const b=document.createElement("button");b.className="spk";b.type="button";b.textContent="🔊";b.onclick=()=>speak(text);el.appendChild(b);}
function systemCtx(voice){const c=ctx(),h=[];if(S.kids)h.push("children under 12");if(S.elderly)h.push("adults 65+");if(S.resp)h.push("someone with asthma/COPD/heart condition");if(S.preg)h.push("a pregnancy");
 const fc=LIVE&&LIVE.hrs.length?` Next-48h AQI forecast (hourly, local time): ${LIVE.hrs.filter((x,i)=>i%3===0).map(x=>x.t.slice(5,10)+" "+x.t.slice(11,13)+"h="+x.aqi).join(", ")}.`:"";
 return `${LANG!=="en"?"Reply ONLY in "+LANGS[LANG][2]+" (its own script), even if the user or the data is in English. Keep AQI, PM2.5, N95 and numbers as they are. ":""}You are Saaf Hawa, a practical urban air-quality assistant for families in cities with severe winter smog (especially India). Household profile: city ${S.city}${S.country?", "+S.country:""}; current AQI ${S.aqi} (${bandName(c.bi)}, ≈${Math.round(c.C)} µg/m³ PM2.5)${LIVE&&!S.manual?" (live estimate)":" (manually set)"}.${fc}${atmosSentence()?" Atmosphere now: "+atmosSentence():""} You have a tool, get_air_and_atmosphere, that fetches live data for any other city: use it for comparisons or other places, and explain weather causes (mixing height, wind, temperature inversion) in plain words. Sensitive members: ${h.join(", ")||"none stated"}; commute: ${t(S.commute)}, ${S.km} km one-way, ${S.days} days/week; outdoors about ${S.out} h/day; cooking: ${S.cook}; heating: ${S.heat}; purifier: ${S.pur}.
Rules: give concrete, low-cost, locally appropriate actions. For each recommendation say briefly WHY it works (cause → effect) and roughly how much it helps (High/Medium/Low, or an approximate % only if well established, e.g. fitted N95 about 70% in real-world use). When forecast data exists, name the best hour to go out. Be honest about uncertainty and myths (houseplants, ozone/ionizer devices, cloth masks). Never diagnose; for chest pain, breathlessness or worsening symptoms advise seeing a doctor. Keep answers under 180 words, short bullets, **bold** sparingly. Reply in ${LANGS[LANG][2]} unless the user writes in another language, in which case use theirs.${voice?" This reply will be SPOKEN ALOUD: at most 60 words, plain sentences, no markdown, no bullets, no emojis, and say numbers the way a person would speak them.":""}`;}
/* the AI can look up live air + atmosphere for ANY city by itself */
const AI_TOOLS=[{
 name:"get_air_and_atmosphere",
 description:"Get live air quality (AQI on the Indian CPCB scale, PM2.5, PM10), a 48-hour AQI forecast and the current atmosphere (temperature, humidity, wind, mixing height, dispersion verdict) for any city in the world. Call it whenever the user asks about a city other than their own, wants a comparison, or asks why the air is bad.",
 inputSchema:{type:"object",properties:{city:{type:"string",description:"City name, e.g. Pune"}},required:["city"]},
 async execute({city}){
  const g=((await jget(GEO+encodeURIComponent(city))).results||[])[0];
  if(!g)throw new Error("city not found");
  const a=await loadAir(g.latitude,g.longitude);
  return{city:g.name,country:g.country,aqi:a.aqi,band:ENG_BANDS[bandIdx(a.aqi)],pm25:Math.round(a.pm25),pm10:Math.round(a.pm10),
   atmosphere:a.wx,forecast_every_3h:a.hrs.filter((x,i)=>i%3===0).slice(0,16).map(x=>x.t.slice(5,16).replace("T"," ")+" AQI "+x.aqi)};
 }}];
function setGreeting(){
 if(history.length||!greetEl)return;const c=ctx();
 let g=`${t("va_aqi",{city:S.city,n:S.aqi,band:bandName(c.bi)})} ${t("h"+c.ei)}`;
 const a=atmosSentence();if(a&&LANG==="en")g+="\n\n"+a;
 g+="\n\n"+t("greet_tail");
 greetEl.innerHTML=md(g);
}
/* ---- cities named inside a question: look them up live instead of assuming the sidebar city ---- */
async function lookupCities(q){
 const res=[];
 for(const c of cityCandidates(q)){
  try{
   const g=((await jget(GEO+encodeURIComponent(c))).results||[])[0];if(!g)continue;
   const a=normC(c),b=normC(g.name);
   if(!(a===b||a.startsWith(b)||b.startsWith(a)))continue;       // the search hit must really match the word
   if(normC(S.city)===b)continue;                                 // already the sidebar city
   if(res.some(r=>normC(r.g.name)===b))continue;
   res.push({g,a:await loadAir(g.latitude,g.longitude)});
  }catch(e){}
  if(res.length>=2)break;
 }
 return res;
}
const cityText=l=>`${l.g.name}${l.g.country?", "+l.g.country:""}: AQI ${l.a.aqi} (${ENG_BANDS[bandIdx(l.a.aqi)]}), PM2.5 ${Math.round(l.a.pm25)} µg/m³, PM10 ${Math.round(l.a.pm10)}. ${atmosSentence(l.a.wx)} Next hours AQI: ${l.a.hrs.filter((x,i)=>i%6===0).slice(0,6).map(x=>x.t.slice(11,13)+"h="+x.aqi).join(", ")}.`;
const cityHuman=l=>`**${l.g.name}${l.g.country?", "+l.g.country:""}**: AQI **${l.a.aqi}** (${ENG_BANDS[bandIdx(l.a.aqi)]}). PM2.5 ≈ ${Math.round(l.a.pm25)}, PM10 ≈ ${Math.round(l.a.pm10)} µg/m³.${atmosSentence(l.a.wx)?"\n"+atmosSentence(l.a.wx):""}`;
async function localize(text){ // built-in answers are English: translate them with the AI when a non-English language is chosen
 if(LANG==="en"||!sample)return text;
 try{const r=await sample(`Translate this text into ${LANGS[LANG][2]}, written in its own script. Keep markdown ** markers, numbers, units, AQI, PM2.5, N95 and city names unchanged. Return only the translation.\n\n${text}`,{modelTier:"quick",cache:true,mode:"translate"});return r.text||text;}catch(e){return text;}
}
async function ask(q){
 if(busy||!q.trim())return;busy=true;$("#sendBtn").disabled=true;
 addMsg("user",q);
 const el=addMsg("assistant","…");let ans;
 if(vaOn)setVA("think");
 const lookups=await lookupCities(q);
 history.push({role:"user",content:q+(lookups.length?"\n\n[Live data just fetched for the city or cities the user named. Answer about THESE cities and use these exact numbers: "+lookups.map(cityText).join(" | ")+"]":"")});
 const quick=(vaOn&&!lookups.length)?intent(q):null;
 if(quick){ans=quick;el.innerHTML=md(ans);}
 else try{
  if(!sample)throw{code:"none"};
  const msgs=history.map(m=>({...m}));msgs[0].content=systemCtx(vaOn)+"\n\nConversation:\n\n"+msgs[0].content;
  const r=await sample(msgs,{cache:false,modelTier:"quick",tools:AI_TOOLS,onText:({text})=>{el.innerHTML=md(text);$("#msgs").scrollTop=1e9;}});
  ans=r.text;el.innerHTML=md(ans);
 }catch(err){ans=lookups.length?lookups.map(cityHuman).join("\n\n"):localAnswer(q);ans=await localize(ans);el.innerHTML=md(ans)+((err&&err.code==="error"&&err.message)?`<div class="small" style="color:#b3261e;margin-top:6px">AI error: ${esc(err.message)}</div>`:"");}
 lookups.forEach(l=>{const b=document.createElement("button");b.type="button";b.className="sec";b.style.margin="8px 6px 0 0";b.textContent="📍 Set "+l.g.name+" as my city";b.onclick=()=>pickCity(l.g.name,l.g.country||"",l.g.latitude,l.g.longitude);el.appendChild(b);});
 history.push({role:"assistant",content:ans});busy=false;$("#sendBtn").disabled=false;
 if(vaOn){setVA("speak");speak(ans,()=>{if(vaOn){setVA("listen");startListening();}});}
 else{addSpk(el,ans);if($("#readAloud").checked)speak(ans);}
}
$("#sendForm").addEventListener("submit",e=>{e.preventDefault();const v=$("#q").value;$("#q").value="";ask(v);});
function buildChips(){const C=["c1","c2","c3","c4","c5"].map(k=>t(k));
 $("#chips").innerHTML=C.map(x=>`<button type="button">${esc(x)}</button>`).join("");}
$("#chips").addEventListener("click",e=>{const b=e.target.closest("button");if(b)ask(b.textContent);});

/* voice input: claude dictation if present, else the browser's speech recognition */
let dict=null,rec=null,listening=false,vBase="",viaVoice=false;
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function micState(on){listening=on;$("#mic").classList.toggle("on",on);}
function micDone(){
 micState(false);
 const v=$("#q").value.trim();
 if(viaVoice&&v){$("#q").value="";viaVoice=false;silentRounds=0;ask(v);return;}
 viaVoice=false;
 if(vaOn&&!busy){ // heard nothing: retry once or twice, then switch off politely
  if(++silentRounds<3){setTimeout(()=>{if(vaOn&&!busy){setVA("listen");startListening();}},400);}
  else{stopVA();$("#voiceMsg").textContent="I didn't hear anything, so I stopped listening. Tap the mic to start again.";}
 }
}
function startListening(){
 const vm=$("#voiceMsg");vm.textContent="";
 vBase="";$("#q").value="";viaVoice=true;
 const fail=m=>{micState(false);viaVoice=false;vm.textContent=m;if(vaOn)stopVA();};
 if(dict){dict.start().catch(e=>fail((e&&e.code==="not_granted")?"Microphone not allowed. You can type instead.":"Voice input unavailable. You can type instead."));return;}
 if(SR){try{rec=new SR();rec.lang=LANGS[LANG][1];rec.interimResults=true;rec.continuous=false;
  rec.onresult=ev=>{let s="";for(const r of ev.results)s+=r[0].transcript;$("#q").value=s;};
  rec.onerror=ev=>{if(ev.error==="no-speech"||ev.error==="aborted")return;fail("Voice error: "+ev.error+". You can type instead.");};
  rec.onend=micDone;rec.start();micState(true);}catch(e){fail("Voice input unavailable.");}return;}
 fail("Voice input isn't supported in this browser. Try Chrome or Edge.");
}
$("#mic").addEventListener("click",()=>{
 if(listening){try{dict?dict.stop():rec&&rec.stop();}catch(e){}return;}
 startListening();
});
async function backendSample(input,opts){
 opts=opts||{};
 const messages=typeof input==="string"?[{role:"user",content:input}]:input;
 const r=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages,tools:!!opts.tools,lang:LANG,mode:opts.mode})});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw{code:r.status===429?"rate_limited":"error",message:(j.detail||j.error||"AI error")};
 if(opts.onText)opts.onText({text:j.text,delta:j.text});
 return{text:j.text,truncated:false};
}
async function initCaps(){
 if(!hasClaude){
  try{const r=await fetch("/api/chat");const j=await r.json();if(j&&j.ai)sample=backendSample;}catch(e){}
  setAiNote=()=>{$("#aiNote").textContent=sample?t("ai_note"):t("ai_off");};setAiNote();
  xlate();return;
 }
 try{sample=await claude.use("sample");}catch(e){sample=null;}
 $("#aiNote").textContent=sample?"Ask anything about smog, masks, purifiers, schools or routines, by typing or by voice. Answers use your profile and the live forecast.":"AI chat isn't enabled in this view, so I'm answering from built-in guidance.";
 try{dict=await claude.use("dictation");if(dict){dict.onPartial(({text})=>{$("#q").value=(vBase+" "+text).trim();});dict.onFinal(({text})=>{vBase=(vBase+" "+text).trim();$("#q").value=vBase;});dict.onState(({state})=>{if(state==="listening")micState(true);else if(state==="idle")micDone();});}}catch(e){dict=null;}
 xlate();
}

/* ---------- init ---------- */
$("#lang").innerHTML=Object.keys(LANGS).map(k=>`<option value="${k}">${LANGS[k][0]}</option>`).join("");$("#lang").value=LANG;
$("#lang").addEventListener("change",e=>{LANG=e.target.value;save();applyStatic();buildChips();setAiNote();renderAll();setVA(vaOn?"listen":"");});
if(!SR&&!hasClaude)$("#mic").style.display="none";
applyStatic();buildPresets();buildChips();fillForm();
var greetEl=addMsg("assistant","…");
renderAll();
setVA("");
initCaps();
fetchLive();
setInterval(()=>{if(S.lat!=null&&!document.hidden)fetchLive();},15*60*1000);
