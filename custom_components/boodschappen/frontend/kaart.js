/* Boodschappen-kaart: lijst, gerechten, bakjes en kooktimers (planning, favorieten en voorraad staan in deel2.js) */
const OVERIG = { n: "Zonder afdeling", e: "🛒" };
let AFD = [], WOORDEN = [], ALLES = [], PROD = new Map(), PLAT = new Map(), CACHE = new Map();
const plat = (s) => s.toLowerCase().replace(/[\s\-'’]/g, "");
function laadProducten() {
  const segs = (t) => (t || "").split(";").filter(Boolean).flatMap((g) => { const k = g.indexOf(" "); return g.slice(k + 1).split(",").map((p) => [p, g.slice(0, k)]); });
  ALLES = []; PROD = new Map(); CACHE = new Map(); WOORDEN = [];
  AFD = (window.BOODSCHAPPEN_DATA || []).map(([n, e, gr, extra], a) => {
    const groepen = gr.map(([g, t]) => { const l = segs(t); l.forEach(([p, em]) => { ALLES.push(p); PROD.set(p, { a, e: em }); WOORDEN.push([p, a, em]); }); return [g, l.map((x) => x[0])]; });
    segs(extra).forEach(([p, em]) => WOORDEN.push([p, a, em]));
    return { n, e, groepen };
  });
  PLAT = new Map([...WOORDEN].reverse().map(([p, a, e]) => [plat(p), { a, e }]));
  PROD.forEach((v, p) => PLAT.set(plat(p), v));
}
laadProducten();
const FAV = "melk,brood,eieren,kaas,boter,yoghurt,bananen,appels,tomaten,komkommer,paprika,uien,knoflook,aardappelen,sla,kipfilet,gehakt,pasta,rijst,koffie,thee,hagelslag,pindakaas,water,chips,wc-papier,keukenpapier,vuilniszakken,vaatwastabletten,wasmiddel".split(",");
const EENHEDEN = "kilogram|kilo|kg|milliliter|ml|centiliter|cl|deciliter|dl|liter|l|gram|gr|g|eetlepels|eetlepel|el|theelepels|theelepel|tl|stuks|stuk|blikken|blikjes|blikje|blik|pakken|pakjes|pakje|pak|zakken|zakjes|zakje|zak|flessen|fles|potten|potjes|potje|pot|bossen|bosje|bos|tenen|teentjes|teentje|teen|plakken|plakjes|plakje|plak|kratten|krat|dozen|doos|bakjes|bakje|bak";
const NORM = { kilogram: "kg", kilo: "kg", milliliter: "ml", centiliter: "cl", deciliter: "dl", liter: "l", gram: "g", gr: "g", eetlepels: "el", eetlepel: "el", theelepels: "tl", theelepel: "tl", stuks: "", stuk: "", blikken: "blik", blikjes: "blik", blikje: "blik", pakken: "pak", pakjes: "pak", pakje: "pak", zakken: "zak", zakjes: "zak", zakje: "zak", flessen: "fles", potten: "pot", potjes: "pot", potje: "pot", bossen: "bos", bosje: "bos", tenen: "teen", teentjes: "teen", teentje: "teen", plakken: "plak", plakjes: "plak", plakje: "plak", kratten: "krat", dozen: "doos", bakjes: "bak", bakje: "bak" };
const MEERV = { teen: "tenen", plak: "plakken", fles: "flessen", krat: "kratten", doos: "dozen", bak: "bakken" };
const BASIS = { kg: ["g", 1000], l: ["ml", 1000], dl: ["ml", 100], cl: ["ml", 10] };
const RE = new RegExp(`^([0-9]+(?:[.,][0-9]+)?)(?: *(${EENHEDEN}) +| +)(.+)$`, "i");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoofd = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const netjes = (s) => s.replace(/½/g, "0,5").replace(/¼/g, "0,25").replace(/¾/g, "0,75").replace(/^\s*[-*•]\s*/, "").replace(/\s+/g, " ").trim();

function ontleed(tekst) {
  const m = tekst.trim().match(RE);
  if (!m) return { n: null, e: "", naam: tekst.trim() };
  let n = parseFloat(m[1].replace(",", "."));
  let e = (m[2] || "").toLowerCase();
  e = e in NORM ? NORM[e] : e;
  if (BASIS[e]) { n *= BASIS[e][1]; e = BASIS[e][0]; }
  return { n, e, naam: m[3].trim() };
}
function hoeveel(n, e) {
  if (n == null) return "";
  let v = n, u = e;
  if (e === "g" || e === "ml") {
    v = v >= 50 ? Math.round(v / 5) * 5 : Math.max(1, Math.round(v));
    if (v >= 1000) { v = Math.round(v / 10) / 100; u = e === "g" ? "kg" : "l"; }
  } else if (e === "el" || e === "tl") v = Math.max(0.5, Math.ceil(v * 2 - 0.01) / 2);
  else v = Math.max(1, Math.ceil(v - 0.01));
  if (v > 1 && MEERV[u]) u = MEERV[u];
  return String(v).replace(".", ",") + (u ? " " + u : "");
}
const tekstVan = (p) => [hoeveel(p.n, p.e), p.naam].filter(Boolean).join(" ");
function zelfde(a, b) {
  a = a.toLowerCase().trim(); b = b.toLowerCase().trim();
  return a === b || a + "en" === b || b + "en" === a || a + "s" === b || b + "s" === a;
}
function herken(naam) {
  const s = naam.toLowerCase().trim();
  if (CACHE.has(s)) return CACHE.get(s);
  // alleen exacte treffers (ook enkelvoud/meervoud) krijgen een afdeling; al het andere blijft "Zonder afdeling"
  const kaal = [s, s + "en", s + "s", s.replace(/en$/, ""), s.replace(/'?s$/, "")];
  let u = null;
  for (const k of kaal) { u = PROD.get(k) || PLAT.get(plat(k)); if (u) break; }
  u ||= { a: AFD.length, e: OVERIG.e };
  CACHE.set(s, u); return u;
}
const SCHOTEL = [["spaghetti|pasta|macaroni|lasagne|penne|tagliatelle|ravioli|bolognese", "🍝"], ["pannenkoek|poffertje", "🥞"], ["pizza", "🍕"], ["soep", "🍲"], ["stamppot|hutspot|boerenkool|zuurkool|stoof", "🥘"], ["burger", "🍔"], ["taco|nacho", "🌮"], ["wrap|burrito|fajita", "🌯"], ["curry|kerrie|korma|tikka", "🍛"], ["nasi|rijst|risotto|paella", "🍚"], ["bami|noodle|noedel|ramen|wok|mie\\b", "🍜"], ["salade", "🥗"], ["sushi", "🍣"], ["shoarma|falafel|pita|gyros", "🥙"], ["friet|patat", "🍟"], ["omelet|eieren|shakshuka", "🍳"], ["kip", "🍗"], ["zalm|vis|kabeljauw|tonijn", "🐟"], ["garna|gamba", "🦐"], ["taart|cake", "🍰"], ["quiche", "🥧"], ["aardappel|gratin", "🥔"], ["biefstuk|vlees|gehakt|sparerib", "🥩"], ["vega|groente", "🥦"]].map(([a, b]) => [new RegExp(a, "i"), b]);
const schotel = (n) => (SCHOTEL.find((x) => x[0].test(n)) || [0, "🍽️"])[1];

/* ---------- bakjes: "Bakje 3: Macaroni (vriezer, 25-12-2026)" ---------- */
const BRE = /^bakje\s+(\d+)\s*:\s*(.+?)(?:\s*\((vriezer|koelkast)(?:,\s*(\d{1,2})-(\d{1,2})-(\d{4}))?\))?$/i;
const PLEK = { vriezer: "❄️", koelkast: "🧊" };
const vandaag = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const nlDatum = (i) => i.split("-").reverse().join("-");
const kort = (d) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
function leesBakje(i) {
  const m = (i.summary || "").trim().match(BRE); if (!m) return null;
  const b = { uid: i.uid, nr: +m[1], naam: m[2], plek: (m[3] || "vriezer").toLowerCase(), datum: m[4] ? new Date(+m[6], +m[5] - 1, +m[4]) : null };
  if (b.datum) {
    // alleen voor de volgorde van "eerst opeten": koelkast 2 dagen, vriezer 3 maanden (richtlijn Voedingscentrum)
    b.tot = new Date(b.datum); if (b.plek === "koelkast") b.tot.setDate(b.tot.getDate() + 2); else b.tot.setMonth(b.tot.getMonth() + 3);
    b.rest = Math.round((b.tot - vandaag()) / 864e5);
  } else b.rest = 1e6;
  return b;
}

/* ---------- kooktimers (gedeeld door beide kaarten) ---------- */
let INFO = null, infoBezig = null;
/* de integratie vertelt welke entiteiten bij de kaart horen */
const laadInfo = (h) => infoBezig ||= h.callWS({ type: "boodschappen/info" }).then((i) => (INFO = i)).catch((e) => { infoBezig = null; throw e; });
const klok = (v) => { v = Math.max(0, Math.ceil(v)); const u = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), q = String(v % 60).padStart(2, "0"); return u ? `${u}:${String(m).padStart(2, "0")}:${q}` : `${m}:${q}`; };
function timers(h) {
  return (INFO?.timers || []).map((id, x) => {
    const t = h?.states[id], a = t?.attributes, i = x + 1;
    if (!t || !["active", "paused", "finished"].includes(t.state)) return null;
    const rest = (Date.parse(a.eind) - Date.now()) / 1000, basis = { i, naam: a.naam || "Timer", duur: a.duur };
    if (t.state === "active") return { ...basis, st: "loopt", rest };
    if (t.state === "paused") return { ...basis, st: "pauze", rest: a.rest };
    return { ...basis, st: "klaar", rest: 0, sinds: -rest * 1000 };
  }).filter(Boolean).sort((a, b) => a.rest - b.rest);
}
const sein = (h) => (INFO?.timers || []).map((id) => h.states[id]?.last_updated || "").join("|");
const timerRij = (t) => `<div class="tm ${t.st}"><span class="tn">${t.st === "klaar" ? "🔔" : "⏲️"} ${esc(t.naam)}</span><b class="tt" data-t="${t.i}">${t.st === "klaar" ? "Klaar!" : klok(t.rest)}</b>${t.st === "klaar" ? `<button data-a="tstop" data-v="${t.i}" class="tok">OK</button>` : `<button data-a="tpauze" data-v="${t.i}" aria-label="${t.st === "pauze" ? "Verder" : "Pauze"}"><ha-icon icon="mdi:${t.st === "pauze" ? "play" : "pause"}"></ha-icon></button><button data-a="tstop" data-v="${t.i}" aria-label="Stop timer"><ha-icon icon="mdi:close"></ha-icon></button>`}<i data-b="${t.i}" style="width:${t.duur ? Math.min(100, Math.max(0, (t.rest / t.duur) * 100)) : 0}%"></i></div>`;
const timerActie = (h, wat, i) => h.callService("boodschappen", wat === "stop" ? "kooktimer_stoppen" : "kooktimer_pauzeren", { nummer: +i });
const MINUTEN = [3, 5, 10, 15, 20, 30];
const leesMinuten = (v) => { const l = String(v ?? "").split(/[,;\s]+/).map(Number).filter((n) => n > 0 && n <= 1440); return l.length ? [...new Set(l)].slice(0, 12) : [3, 5, 10, 15]; };
/* knoppen om meteen een timer te starten, met een formulier voor een eigen naam en tijd */
const startVak = (minuten, open) => `<div class="snel"><div class="sk">${minuten.map((m) => `<button type="button" data-a="tsnel" data-v="${m}">${m} min</button>`).join("")}${open ? "" : '<button type="button" data-a="tanders">Anders…</button>'}</div>
  <form ${open ? "" : "hidden"}><input class="sn" maxlength="100" placeholder="Waarvoor? Bijv. eieren" aria-label="Naam van de timer"><input class="sm" inputmode="decimal" placeholder="min" aria-label="Minuten"><button aria-label="Timer starten"><ha-icon icon="mdi:play"></ha-icon></button></form></div>`;
async function snelStart(root, h, min) {
  const naam = root.querySelector(".sn"), veld = root.querySelector(".sm"), m = min ?? parseFloat(veld.value.replace(",", "."));
  if (!(m > 0 && m <= 1440)) throw new Error("Vul het aantal minuten in");
  await h.callService("boodschappen", "kooktimer_starten", { naam: netjes(naam.value) || `${String(m).replace(".", ",")} minuten`, minuten: m }, undefined, false);
  naam.value = veld.value = "";
}
function tik(root, h) {
  const l = timers(h);
  l.forEach((t) => {
    if (t.st !== "loopt") return;
    root.querySelectorAll(`[data-t="${t.i}"]`).forEach((e) => (e.textContent = klok(t.rest)));
    root.querySelectorAll(`[data-b="${t.i}"]`).forEach((e) => (e.style.width = Math.max(0, (t.rest / t.duur) * 100) + "%"));
  });
  if (l.some((t) => t.st === "klaar" && t.sinds < 60000)) piep();
}
let geluid, vorige = 0;
const wek = () => { try { geluid ||= new (window.AudioContext || window.webkitAudioContext)(); if (geluid.state === "suspended") geluid.resume(); } catch (e) { /* geen geluid */ } };
window.addEventListener("pointerdown", wek, { passive: true });
function piep() {
  if (Date.now() - vorige < 1900) return; vorige = Date.now(); wek();
  if (geluid?.state !== "running") return;
  [0, 0.22, 0.44].forEach((d) => {
    const o = geluid.createOscillator(), g = geluid.createGain(), t = geluid.currentTime + d;
    o.frequency.value = 1050; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(g).connect(geluid.destination); o.start(t); o.stop(t + 0.2);
  });
}
const TCSS = `
.tm{position:relative;display:flex;align-items:center;gap:6px;min-height:56px;padding:4px 6px 4px 14px;border-radius:14px;background:var(--card-background-color);overflow:hidden}
.tm .tn{flex:1;min-width:0;overflow-wrap:anywhere;font-size:16px}
.tm .tt{font-size:22px;font-variant-numeric:tabular-nums;padding:0 6px}
.tm button{width:48px;height:48px;border-radius:24px;border:0;background:none;color:inherit;font:inherit;cursor:pointer;flex:none}
.tm i{position:absolute;left:0;bottom:0;height:4px;background:var(--primary-color,#03a9f4);transition:width 1s linear}
.tm.pauze .tt{opacity:.55}
.tm.klaar{background:var(--error-color,#db4437);color:#fff;animation:puls 1s infinite alternate}
.tm.klaar .tok{width:auto;padding:0 20px;background:rgba(255,255,255,.25);font-weight:600}
@keyframes puls{to{filter:brightness(1.25)}}
@media (prefers-reduced-motion:reduce){.tm.klaar{animation:none}}
.snel{display:grid;gap:8px}.snel .sk{display:flex;flex-wrap:wrap;gap:8px}.snel form{display:flex;gap:8px}.snel form[hidden]{display:none}
.snel button{height:44px;border:0;border-radius:22px;padding:0 16px;background:var(--secondary-background-color,#eee);color:var(--primary-text-color);font:inherit;font-size:15px;cursor:pointer;flex:1 0 auto}
.snel form button{flex:none;width:48px;padding:0;background:var(--primary-color,#03a9f4);color:var(--text-primary-color,#fff)}
.snel input{box-sizing:border-box;height:44px;min-width:0;border:1px solid var(--divider-color,#ddd);border-radius:12px;padding:0 12px;background:var(--card-background-color);color:var(--primary-text-color);font:inherit;font-size:16px}
.snel .sn{flex:1}.snel .sm{width:68px;flex:none}
`;

const CSS = TCSS + `
:host{display:block;--rand:var(--divider-color,#ddd);--accent:var(--primary-color,#03a9f4);color:var(--primary-text-color);font-family:var(--ha-font-family-body,Roboto,sans-serif)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
button,input,textarea{font:inherit;color:inherit}
button{border:0;background:none;cursor:pointer;touch-action:manipulation}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.app{height:var(--h,100vh);display:flex;flex-direction:column;overflow:hidden;background:var(--primary-background-color);position:relative}
.nav{display:flex;gap:8px;padding:10px 12px 0;align-items:center}
.nav button{height:48px;border-radius:24px;padding:0 6px;display:flex;align-items:center;justify-content:center;gap:6px;font-weight:500;font-size:15px;white-space:nowrap}
.nav ha-icon{--mdc-icon-size:20px}.wide .nav button{font-size:16px}
@media (max-width:420px){.nav .home~.tab ha-icon,.nav .klokje{display:none}}
.nav .tab{flex:1;background:var(--card-background-color)}
.nav .tab.aan{background:var(--accent);color:var(--text-primary-color,#fff)}
.nav .home{padding:0;width:48px;flex:none;background:var(--card-background-color)}
.wide .nav .tab{flex:none;min-width:190px}
.pag{flex:1;min-height:0;display:none;flex-direction:column}
.pag.aan{display:flex}
.balk{display:flex;gap:8px;padding:12px}
.veld{flex:1;min-width:0;height:52px;border-radius:26px;border:1px solid var(--rand);background:var(--card-background-color);padding:0 20px;font-size:17px}
.rond{width:52px;height:52px;border-radius:26px;flex:none;background:var(--accent);color:var(--text-primary-color,#fff);display:grid;place-items:center}
.rond.licht{background:var(--card-background-color);color:inherit;border:1px solid var(--rand)}
.kolommen{flex:1;min-height:0;display:flex}
.lijst,.kies{flex:1;min-height:0;min-width:0;overflow-y:auto;overscroll-behavior:contain;padding:0 12px calc(24px + env(safe-area-inset-bottom))}
.kies{display:none}
.kiezen .kies{display:block}
.wide .kies{display:block}.wide .btn-kies{display:none}
h3{margin:16px 4px 6px;font-size:14px;font-weight:500;color:var(--secondary-text-color);display:flex;align-items:center;gap:8px}
h3 span{flex:1}
.groep{background:var(--card-background-color);border-radius:14px;overflow:hidden}
.rij{display:flex;align-items:center;border-top:1px solid var(--rand)}
.rij:first-child{border-top:0}
.rij .vink{flex:1;min-width:0;min-height:54px;display:flex;align-items:center;gap:14px;padding:8px 4px 8px 14px;text-align:left;font-size:17px}
.bol{width:26px;height:26px;border-radius:13px;border:2px solid var(--secondary-text-color);flex:none;display:grid;place-items:center;--mdc-icon-size:18px}
.nm{flex:1;min-width:0;overflow-wrap:anywhere}
.hv{color:var(--secondary-text-color);font-size:15px;white-space:nowrap}
.rij .meer{width:48px;height:54px;color:var(--secondary-text-color);flex:none}
.klaar .bol,.bol.aan{background:var(--success-color,#43a047);border-color:var(--success-color,#43a047);color:#fff}
.klaar .nm{text-decoration:line-through;color:var(--secondary-text-color)}
.em{font-size:24px;width:30px;text-align:center;flex:none;line-height:1}
.klaar .em{opacity:.5}
.links{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
.wide .links{flex:0 0 42%}
.kiezen .links{display:none}.wide .links{display:flex}
.vg{margin:0 12px 4px;padding:12px 16px;border-radius:14px;background:var(--card-background-color)}
.vg[hidden]{display:none}
.vg div{display:flex;justify-content:space-between;font-size:15px;margin-bottom:8px}
.vg p{margin:0;height:12px;border-radius:6px;background:var(--rand);overflow:hidden}
.vg i{display:block;height:100%;width:0;border-radius:6px;background:var(--success-color,#43a047);transition:width .4s}
.tbalk{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px;padding:10px 12px 0}
.tbalk:empty{display:none}
.leeg{text-align:center;padding:48px 20px;color:var(--secondary-text-color);line-height:1.5}
.leeg .em{display:block;width:auto;font-size:52px;margin-bottom:14px}
.chips{display:flex;gap:8px;overflow-x:auto;padding:0 0 10px;scrollbar-width:none;position:sticky;top:0;background:var(--primary-background-color);z-index:1}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;height:44px;border-radius:22px;padding:0 16px;background:var(--card-background-color);border:1px solid var(--rand);white-space:nowrap}
.chip.aan{background:var(--accent);border-color:var(--accent);color:var(--text-primary-color,#fff)}
.tegels{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px}
.wide .tegels{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}
.tegel{min-height:84px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:14px;background:var(--card-background-color);padding:8px 5px;font-size:14px;line-height:1.25;position:relative;overflow-wrap:anywhere;hyphens:auto;border:2px solid transparent}
.tegel.op{border-color:var(--success-color,#43a047)}
.tegel .em{font-size:30px;width:auto}
.tegel b{position:absolute;top:4px;right:6px;font-size:12px;color:var(--success-color,#43a047)}
.tegel.nieuw{min-height:56px;grid-column:1/-1;background:var(--accent);color:var(--text-primary-color,#fff);font-weight:500}
.scroll{flex:1;min-height:0;overflow-y:auto;padding:12px 12px calc(24px + env(safe-area-inset-bottom))}
.gerechten{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.wide .gerechten{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}
.gerecht{min-height:104px;border-radius:16px;background:var(--card-background-color);padding:14px;text-align:left;display:flex;flex-direction:column;justify-content:space-between;gap:8px;font-size:17px;font-weight:500;overflow-wrap:anywhere}
.gerecht .em{font-size:38px;width:auto;text-align:left}
.gerecht small{display:block;margin-top:4px;font-weight:400;font-size:13px;color:var(--secondary-text-color)}
.gerecht.plus{border:2px dashed var(--rand);background:none;align-items:center;justify-content:center;color:var(--secondary-text-color)}
.laag{position:absolute;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;z-index:5}
.wide .laag{align-items:center}
.vel{background:var(--card-background-color);width:100%;max-width:560px;max-height:94%;border-radius:22px 22px 0 0;display:flex;flex-direction:column;padding:18px 18px calc(18px + env(safe-area-inset-bottom));gap:14px}
.wide .vel{border-radius:22px}
.kop{display:flex;align-items:center;gap:8px;font-size:20px;font-weight:500}
.kop span{flex:1;min-width:0;overflow-wrap:anywhere}
.kop button{width:44px;height:44px;flex:none;color:var(--secondary-text-color)}
.pers{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:17px}
.stap{display:flex;align-items:center;gap:6px}
.stap button{width:52px;height:52px;border-radius:26px;background:var(--primary-background-color);font-size:26px;line-height:1}
.stap output{min-width:44px;text-align:center;font-size:24px;font-weight:500}
.ingr{overflow-y:auto;min-height:60px;border:1px solid var(--rand);border-radius:14px}
.ingr .vink{min-height:48px;font-size:16px}
.uit .nm,.uit .hv{opacity:.45;text-decoration:line-through}
.hint{font-size:14px;color:var(--secondary-text-color);margin:0;line-height:1.45}
.vel label{display:flex;flex-direction:column;gap:6px;font-size:14px;color:var(--secondary-text-color)}
.vel input,.vel textarea{color:var(--primary-text-color);background:var(--primary-background-color);border:1px solid var(--rand);border-radius:12px;padding:12px 14px;font-size:17px;width:100%}
.vel textarea{min-height:180px;resize:vertical;line-height:1.5}
.knop{height:54px;border-radius:27px;background:var(--accent);color:var(--text-primary-color,#fff);font-weight:500;font-size:17px;padding:0 20px;flex:1}
.knop.licht{background:var(--primary-background-color);color:inherit}
.knop.rood{background:var(--error-color,#db4437);color:#fff}
.knop:disabled{opacity:.5}
.knoppen{display:flex;gap:10px}
.klein{height:44px;border-radius:22px;padding:0 16px;background:var(--card-background-color);border:1px solid var(--rand);font-size:14px;color:var(--primary-text-color)}
.bsam{margin:0 2px 12px;font-size:16px;line-height:1.5}.bsam b{font-weight:500}
.bakjes{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}
.wide .bakjes{grid-template-columns:repeat(5,1fr)}
.bak{position:relative;min-height:132px;border-radius:16px;background:var(--card-background-color);padding:36px 8px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:15px;line-height:1.25;overflow-wrap:anywhere;hyphens:auto;border:2px solid transparent}
.bak .nr{position:absolute;top:8px;left:8px;min-width:26px;height:26px;padding:0 7px;border-radius:13px;background:var(--accent);color:var(--text-primary-color,#fff);display:grid;place-items:center;font-size:14px;font-weight:600}
.bak .pl{position:absolute;top:10px;right:10px;font-size:16px;line-height:1}
.bak .em{font-size:28px;width:auto}
.bak small{font-size:12px;color:var(--secondary-text-color)}
.bak.vrij{background:none;border:2px dashed var(--rand);color:var(--secondary-text-color)}
.bak.vrij .nr{background:var(--rand);color:var(--primary-text-color)}
.letop{padding:12px 14px;border-radius:12px;border:2px solid var(--warning-color,#ffa600);margin:0;font-size:15px}
.nrs{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
.nrs button{height:48px;border-radius:14px;background:var(--primary-background-color);font-weight:500;font-size:17px}
.nrs .aan{background:var(--accent);color:var(--text-primary-color,#fff)}.nrs button:disabled{opacity:.3;cursor:default}
.keuze{display:flex;flex-wrap:wrap;gap:8px;max-height:148px;overflow-y:auto}
.keuze .chip{background:var(--primary-background-color)}
.keuze .chip.aan{background:var(--accent)}
.vel input[type=date]{min-height:50px;color-scheme:light dark}
.feit{display:grid;grid-template-columns:auto 1fr;gap:8px 18px;font-size:17px;margin:0}.feit dt{color:var(--secondary-text-color)}.feit dd{margin:0}
.seg{display:flex;gap:6px;padding:4px;border-radius:26px;background:var(--primary-background-color)}
.seg button{flex:1;height:44px;border-radius:22px;font-weight:500}
.seg .aan{background:var(--accent);color:var(--text-primary-color,#fff)}
.vs{overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain;padding:2px}
.vs>*{flex:none}
.vs h4{margin:4px 0 0;font-size:16px;font-weight:500}
.ktimers{display:grid;gap:8px}.wide .ktimers:not(.alletimers){grid-template-columns:1fr 1fr}.alletimers:not(:empty){margin-bottom:12px}
.ktimers .tm{background:var(--primary-background-color)}.ktimers .tm.klaar{background:var(--error-color,#db4437)}
.tm button.start{width:auto;padding:0 18px;background:var(--accent);color:var(--text-primary-color,#fff);font-weight:500}
.nodig{margin:0;padding:0;list-style:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px 16px;font-size:16px}
.nodig b{font-weight:500;color:var(--secondary-text-color)}
.stappen{display:flex;flex-direction:column;gap:8px}
.stappen button{display:flex;gap:14px;text-align:left;padding:12px 14px;border-radius:14px;background:var(--primary-background-color);font-size:17px;line-height:1.45;align-items:flex-start}
.stappen b{flex:none;width:26px;height:26px;border-radius:13px;background:var(--accent);color:var(--text-primary-color,#fff);display:grid;place-items:center;font-size:14px}
.stappen .af{opacity:.45;text-decoration:line-through}
.trij{display:flex;gap:8px;margin-bottom:8px;align-items:center;color:var(--secondary-text-color)}
.trij input:first-child{flex:1;min-width:0}.trij .tm-min{width:84px;flex:none}
.trij button{width:44px;height:44px;flex:none}
.wide .vel.breed{max-width:820px}
.toast{position:absolute;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#323232;color:#fff;border-radius:12px;padding:14px 20px;z-index:9;max-width:90%;font-size:15px}
.toast[hidden]{display:none}
`;

class BoodschappenCard extends HTMLElement {
  setConfig(c) {
    this.eigen = c; this.c = { aantal_bakjes: 15, favorieten: FAV, terug: {}, ...c };
    this.items = null; this.ger = null; this.tijdelijk = {}; this.tab = "lijst"; this.cat = -1; this.rijtje = Promise.resolve();
    if (!this.shadowRoot) { this.attachShadow({ mode: "open" }); this._bouw(); }
  }
  set hass(h) {
    const eerst = !this._h; this._h = h;
    const n = sein(h); if (n !== this._sein) { this._sein = n; this._tekenTimers(); }
    if (eerst) { this._terugknop(); if (this.isConnected) this._start(); } else if (this.c.menu) this._terugknop();
  }
  getCardSize() { return 12; }
  static getStubConfig() { return {}; }

  connectedCallback() {
    this._maat = () => {
      const top = Math.max(0, this.getBoundingClientRect().top + (window.scrollY || 0));
      this.style.setProperty("--h", Math.max(320, window.innerHeight - top) + "px");
      this.$(".app").classList.toggle("wide", this.clientWidth >= 760);
    };
    this._ro = new ResizeObserver(this._maat); this._ro.observe(this);
    window.addEventListener("resize", this._maat);
    requestAnimationFrame(this._maat); setTimeout(this._maat, 600);
    if (this._h) this._start();
    const doel = location.hash.slice(1); if (["lijst", "gerechten", "planning", "bakjes"].includes(doel)) setTimeout(() => this._h && this._a_tab(doel), 0);
    this._tik = setInterval(() => { if (this._h) { tik(this.shadowRoot, this._h); this._planTik(); } }, 1000);
    this._data = () => { laadProducten(); this._tekenLijst(); this._tekenKies(); };
    window.addEventListener("boodschappen-data", this._data);
    if (!AFD.length && window.BOODSCHAPPEN_DATA) this._data();
  }
  disconnectedCallback() {
    clearInterval(this._tik); window.removeEventListener("boodschappen-data", this._data);
    this._ro?.disconnect(); window.removeEventListener("resize", this._maat);
    (this._subs || []).forEach((p) => p.then((u) => u()).catch(() => {})); this._subs = null;
  }
  async _start(poging = 0) {
    try { this.c = { ...this.c, ...(await laadInfo(this._h)), ...this.eigen }; }
    catch (e) { // vlak na een herstart is de integratie soms nog niet klaar
      if (!this.isConnected) return;
      if (poging > 1) this._toast("Boodschappen is nog niet ingesteld of nog aan het opstarten");
      return void setTimeout(() => this.isConnected && this._start(poging + 1), 3000);
    }
    if (!this.isConnected) return;
    this._abonneer(); this._sein = sein(this._h); this._tekenTimers();
    if (this.tab === "planning") this._laadPlan();
  }
  _abonneer() {
    if (this._subs) return;
    const sub = (entity_id, cb) => {
      const p = this._h.connection.subscribeMessage((m) => cb(m.items || []), { type: "todo/item/subscribe", entity_id });
      p.catch(() => this._toast(`Kan ${entity_id} niet laden`)); return p;
    };
    this._subs = [
      sub(this.c.lijst, (i) => { this.items = i; this.tijdelijk = {}; this._tekenLijst(); this._tekenKies(); }),
      sub(this.c.gerechten, (i) => { this.ger = i; this._tekenGerechten(); this._tekenPlan(); }),
      sub(this.c.instellingen, (i) => { this.inst = i; this._tekenLijst(); this._tekenKies(); }),
      sub(this.c.bakjes, (i) => { this.bakItems = i; this._tekenBakjes(); this._tekenPlan(); }),
    ];
  }
  $(s) { return this.shadowRoot.querySelector(s); }

  _bouw() {
    this.shadowRoot.innerHTML = `<style>${CSS}${BoodschappenCard.extraCss || ""}</style><div class="app" lang="nl">
      <div class="nav"><button class="home" data-a="home" aria-label="Terug naar dashboard" hidden><ha-icon icon="mdi:home"></ha-icon></button>
        <button class="tab aan" data-a="tab" data-v="lijst"><ha-icon icon="mdi:cart-outline"></ha-icon><span class="t-lijst">Lijst</span></button>
        <button class="tab" data-a="tab" data-v="gerechten"><ha-icon icon="mdi:silverware-fork-knife"></ha-icon>Gerechten</button>
        <button class="tab" data-a="tab" data-v="planning"><ha-icon icon="mdi:calendar-week"></ha-icon>Planning</button>
        <button class="tab" data-a="tab" data-v="bakjes"><ha-icon icon="mdi:food-takeout-box-outline"></ha-icon>Bakjes</button>
        <button class="home klokje" data-a="timers" aria-label="Kooktimers"><ha-icon icon="mdi:timer-outline"></ha-icon></button></div>
      <div class="tbalk"></div>
      <div class="pag aan" data-p="lijst">
        <form class="balk"><button type="button" class="rond licht btn-kies" data-a="kies" aria-label="Producten kiezen"><ha-icon icon="mdi:view-grid-plus-outline"></ha-icon></button>
          <input class="veld" placeholder="Wat heb je nodig?" aria-label="Product toevoegen" autocomplete="off" enterkeyhint="done">
          <button class="rond" aria-label="Toevoegen"><ha-icon icon="mdi:plus"></ha-icon></button></form>
        <div class="kolommen"><div class="links"><div class="vg" hidden><div><span class="vg-t"></span><b class="vg-p"></b></div><p role="progressbar" aria-label="Voortgang boodschappen" aria-valuemin="0" aria-valuemax="100"><i></i></p></div><div class="lijst"></div></div><div class="kies"></div></div></div>
      <div class="pag" data-p="gerechten"><div class="scroll"><div class="gerechten"></div></div></div>
      <div class="pag" data-p="planning"><div class="scroll plan"></div></div>
      <div class="pag" data-p="bakjes"><div class="scroll"><p class="bsam"></p><div class="bakjes"></div></div></div>
      <div class="dlg"></div><div class="toast" role="status" hidden></div></div>`;
    const veld = this.$(".veld");
    this.$("form").addEventListener("submit", (e) => { e.preventDefault(); this._typ(veld.value); });
    veld.addEventListener("input", () => { this._kiesAan(!!veld.value.trim() || this._handm); this._tekenKies(); });
    this.shadowRoot.addEventListener("click", (e) => {
      const b = e.target.closest?.("[data-a]");
      if (b) this["_a_" + b.dataset.a]?.(b.dataset.v, b);
      else if (e.target.classList?.contains("laag") && !e.target.querySelector("textarea")) this._sluit();
    });
  }
  _terugknop() {
    // op een dashboard: huisje naar de pagina uit "terug"; in de zijbalk op een smal scherm: het menu
    const t = this.c.terug, menu = this.c.menu && (this.smal || this._h.dockedSidebar === "always_hidden"), b = this.$(".home:not(.klokje)");
    this._thuis = typeof t === "string" ? t : t[(this._h.user?.name || "").toLowerCase()];
    b.hidden = !(this._thuis || menu); b.style.display = b.hidden ? "none" : "";
    b.setAttribute("aria-label", this._thuis ? "Terug naar dashboard" : "Menu openen");
    b.firstElementChild.setAttribute("icon", this._thuis ? "mdi:home" : "mdi:menu");
  }
  _toast(t) {
    const el = this.$(".toast"); el.textContent = t; el.hidden = false;
    clearTimeout(this._tt); this._tt = setTimeout(() => (el.hidden = true), 2600);
  }

  /* ---------- acties op de lijst ---------- */
  _svc(dienst, data) { return this._h.callService("todo", dienst, data, { entity_id: this.c.lijst }); }
  _doe(fn) { // één voor één, zodat snel tikken geen dubbele regels geeft
    this.rijtje = this.rijtje.then(async () => {
      try {
        await fn();
        const r = await this._h.callWS({ type: "todo/item/list", entity_id: this.c.lijst });
        this.items = r.items; this.tijdelijk = {};
      } catch (e) { this.tijdelijk = {}; this._toast("Niet gelukt: " + (e?.message || "geen verbinding")); }
      this._tekenLijst(); this._tekenKies();
    });
    return this.rijtje;
  }
  async _voegToe(tekst, tegel) {
    const p = ontleed(tekst), open = (this.items || []).filter((i) => i.status !== "completed");
    const kand = open.map((i) => ({ i, q: ontleed(i.summary) })).filter((x) => zelfde(x.q.naam, p.naam));
    const m = kand.find((x) => x.q.e === p.e) || (p.n == null ? kand[0] : kand.find((x) => x.q.n == null));
    if (m) {
      if (p.n == null && (!tegel || m.q.e)) return this._toast(`${hoofd(p.naam)} staat al op de lijst`);
      const n = m.q.n == null && p.e ? p.n : (m.q.n ?? 1) + (p.n ?? 1);
      const nieuw = tekstVan({ n, e: p.e, naam: m.q.naam });
      await this._svc("update_item", { item: m.i.uid, rename: nieuw });
      return this._toast(`Nu ${nieuw}`);
    }
    const oud = (this.items || []).find((i) => i.status === "completed" && zelfde(ontleed(i.summary).naam, p.naam));
    if (oud) await this._svc("update_item", { item: oud.uid, status: "needs_action", ...(oud.summary !== tekst ? { rename: tekst } : {}) });
    else await this._svc("add_item", { item: tekst });
    this._toast(`${hoofd(p.naam)} toegevoegd`);
  }
  _typ(v) {
    const delen = v.split(/,\s+|;|\n/).map(netjes).filter(Boolean);
    if (!delen.length) return;
    this.$(".veld").value = ""; this._kiesAan(this._handm); this._tekenKies();
    delen.forEach((d) => this._doe(() => this._voegToe(d)));
  }
  _kiesAan(aan) { this.$(".kolommen").classList.toggle("kiezen", !!aan); }

  _a_tab(v) {
    this.tab = v; if (v === "bakjes") this._tekenBakjes(); if (v === "planning") this._laadPlan();
    this.shadowRoot.querySelectorAll(".tab").forEach((b) => b.classList.toggle("aan", b.dataset.v === v));
    this.shadowRoot.querySelectorAll(".pag").forEach((b) => b.classList.toggle("aan", b.dataset.p === v));
  }
  _a_home() {
    if (!this._thuis) return void this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    history.pushState(null, "", this._thuis); window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } })); }
  _a_kies() {
    this._handm = !this._handm; this._kiesAan(this._handm);
    this.$(".btn-kies ha-icon").setAttribute("icon", this._handm ? "mdi:format-list-checks" : "mdi:view-grid-plus-outline");
    this.$(".btn-kies").setAttribute("aria-label", this._handm ? "Terug naar lijst" : "Producten kiezen");
  }
  _a_cat(v) { this.cat = +v; this._tekenKies(); this.$(".kies").scrollTop = 0; }
  _a_tegel(v) { this._doe(() => this._voegToe(v, true)); if (this.$(".veld").value) { this.$(".veld").value = ""; this._kiesAan(this._handm); this._tekenKies(); } }
  _a_nieuw() { this._typ(this.$(".veld").value); }
  _a_vink(uid) {
    const it = this.items.find((i) => i.uid === uid); if (!it) return;
    const st = (this.tijdelijk[uid] || it.status) === "completed" ? "needs_action" : "completed";
    this.tijdelijk[uid] = st; this._tekenLijst();
    this._doe(() => this._svc("update_item", { item: uid, status: st }));
  }
  _a_leeg() {
    this._vel(`<div class="kop"><span>Klaar met winkelen?</span></div><p class="hint">Alles wat in je mandje ligt verdwijnt van de lijst. Wat je nog niet hebt, blijft staan.</p>
      <div class="knoppen"><button class="knop licht" data-a="sluit">Annuleren</button><button class="knop" data-a="leegja">Mandje leegmaken</button></div>`);
  }
  _a_leegja() {
    this._sluit();
    this._doe(async () => {
      const l = this.items.filter((i) => i.status === "completed").map((i) => ontleed(i.summary).naam);
      await this._svc("remove_completed_items", {}); this._telAankopen(l).catch(() => {});
    });
  }
  _a_wijzig(uid) {
    const it = this.items.find((i) => i.uid === uid); if (!it) return;
    this._uid = uid;
    this._vel(`<div class="kop"><span>Product wijzigen</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <label>Hoeveelheid en naam<input class="w" value="${esc(it.summary)}"></label>
      <div class="knoppen"><button class="knop rood" data-a="weg">Verwijderen</button><button class="knop" data-a="bewaar">Opslaan</button></div>`);
  }
  _a_weg() { const u = this._uid; this._sluit(); this._doe(() => this._svc("remove_item", { item: [u] })); }
  _a_bewaar() { const u = this._uid, t = netjes(this.$(".w").value); if (!t) return; this._sluit(); this._doe(() => this._svc("update_item", { item: u, rename: t })); }

  /* ---------- gerechten ---------- */
  _lees(g) {
    const d = { ingr: [], stappen: [], timers: [] }; let deel = "ingr", basis = 4;
    (g.description || "").split("\n").map(netjes).filter(Boolean).forEach((r, i) => {
      const m = i === 0 && r.match(/^([0-9]+) *(?:personen|persoon|pers)/i);
      if (m) basis = +m[1];
      else if (/^bereiding:?$/i.test(r)) deel = "stappen";
      else if (/^timers:?$/i.test(r)) deel = "timers";
      else if (deel === "stappen") d.stappen.push(r.replace(/^\d+[.)]\s+/, ""));
      else if (deel === "timers") { const t = r.match(/^(.+): *([0-9]+(?:[.,][0-9]+)?) *min/i); if (t) d.timers.push({ naam: t[1].trim(), min: parseFloat(t[2].replace(",", ".")) }); }
      else d.ingr.push(r);
    });
    return { basis, ...d };
  }
  _a_open(uid) {
    const g = this.ger.find((x) => x.uid === uid); if (!g) return;
    const l = this._lees(g); this.g = { uid, naam: g.summary, ...l, pers: l.basis, uit: this._inHuis(l.ingr), af: new Set(), tab: "lijst" }; this._tekenGerecht();
  }
  _a_pers(d) { this.g.pers = Math.min(50, Math.max(1, this.g.pers + +d)); this._tekenGerecht(); }
  _a_ing(i) { const s = this.g.uit; s.has(+i) ? s.delete(+i) : s.add(+i); this._tekenGerecht(); }
  _tekenGerecht() {
    const g = this.g, sc = this.$(".ingr")?.scrollTop || 0;
    const hoev = (t) => { const p = ontleed(t); return [hoeveel(p.n == null ? null : (p.n * g.pers) / g.basis, p.e), p.naam]; };
    const kop = `<div class="kop"><span>${schotel(g.naam)} ${esc(g.naam)}</span><button data-a="bewerk" aria-label="Gerecht bewerken"><ha-icon icon="mdi:pencil"></ha-icon></button><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="seg"><button data-a="gtab" data-v="lijst" class="${g.tab === "lijst" ? "aan" : ""}">Boodschappen</button><button data-a="gtab" data-v="koken" class="${g.tab === "koken" ? "aan" : ""}">Koken</button></div>`;
    const pers = `<div class="pers"><span>Aantal personen</span><div class="stap"><button data-a="pers" data-v="-1" aria-label="Minder personen">−</button><output>${g.pers}</output><button data-a="pers" data-v="1" aria-label="Meer personen">+</button></div></div>`;
    if (g.tab === "koken") {
      const vs = this.$(".vs")?.scrollTop || 0;
      this._vel(`${kop}<div class="vs">${g.timers.length ? '<h4>Timers</h4><div class="ktimers"></div>' : ""}
        <h4>Bereiding</h4>${g.stappen.length ? `<div class="stappen">${g.stappen.map((t, i) => `<button data-a="stap" data-v="${i}" class="${g.af.has(i) ? "af" : ""}"><b>${g.af.has(i) ? "✓" : i + 1}</b><span>${esc(t)}</span></button>`).join("")}</div>` : '<p class="hint">Nog geen bereiding ingevuld. Tik op het potlood om stappen en timers toe te voegen.</p>'}
        <h4>Dit heb je nodig</h4>${pers}<ul class="nodig">${g.ingr.map((t) => { const [h, n] = hoev(t); return `<li>${herken(n).e} <b>${h}</b> ${esc(n)}</li>`; }).join("")}</ul></div><button class="knop licht" style="flex:none" data-a="bdoe">❄️ Restjes in een bakje doen</button>`, true);
      this.$(".vs").scrollTop = vs; this._tekenTimers(); return;
    }
    const rijen = g.ingr.map((t, i) => {
      const [h, n] = hoev(t), uit = g.uit.has(i);
      return `<div class="rij ${uit ? "uit" : ""}"><button class="vink" data-a="ing" data-v="${i}" role="checkbox" aria-checked="${!uit}"><span class="bol ${uit ? "" : "aan"}">${uit ? "" : '<ha-icon icon="mdi:check"></ha-icon>'}</span><span class="em" aria-hidden="true">${herken(n).e}</span><span class="nm">${esc(hoofd(n))}</span><span class="hv" style="padding-right:10px">${h}</span></button></div>`;
    }).join("");
    const n = g.ingr.length - g.uit.size;
    this._vel(`${kop}${pers}<p class="hint">${g.uit.size && this._inHuis(g.ingr).size ? "Je vaste voorraad staat al uit. " : ""}Heb je iets al in huis? Tik het uit.</p><div class="ingr">${rijen || '<p class="leeg">Nog geen ingrediënten. Tik op het potlood.</p>'}</div>
      <button class="knop" style="flex:none" data-a="oplijst" ${n ? "" : "disabled"}>Zet ${n} ${n === 1 ? "product" : "producten"} op de lijst</button>`);
    this.$(".ingr").scrollTop = sc;
  }
  _a_gtab(v) { this.g.tab = v; this._tekenGerecht(); }
  _a_stap(i) { const s = this.g.af; s.has(+i) ? s.delete(+i) : s.add(+i); this._tekenGerecht(); }

  /* ---------- bakjes ---------- */
  _bakjes() { return (this.bakItems || []).filter((i) => i.status !== "completed").map(leesBakje).filter(Boolean); }
  _tekenBakjes() {
    if (!this.bakItems) return;
    const l = this._bakjes(), max = this.c.aantal_bakjes, nrs = [...new Set([...Array.from({ length: max }, (_, i) => i + 1), ...l.map((b) => b.nr)])].sort((a, b) => a - b);
    const vol = new Set(l.map((b) => b.nr)).size, eerst = [...l].sort((a, b) => a.rest - b.rest)[0];
    this.$(".bsam").innerHTML = l.length ? `<b>${vol}</b> gevuld, <b>${nrs.length - vol}</b> vrij.${eerst.datum ? ` Eerst opeten: <b>bakje ${eerst.nr}, ${esc(eerst.naam)}</b>.` : ""}` : "Alle bakjes zijn leeg. Tik op een nummer om er iets in te doen.";
    this.$(".bakjes").innerHTML = nrs.map((n) => {
      const in_ = l.filter((b) => b.nr === n);
      return in_.length ? in_.map((b) => `<button class="bak" data-a="bopen" data-v="${esc(b.uid)}"><span class="nr">${n}</span><span class="pl" role="img" aria-label="${b.plek}">${PLEK[b.plek]}</span><span class="em" aria-hidden="true">${schotel(b.naam)}</span><span>${esc(b.naam)}</span><small>${b.datum ? kort(b.datum) : "Geen datum"}</small></button>`).join("")
        : `<button class="bak vrij" data-a="bnieuw" data-v="${n}"><span class="nr">${n}</span>Leeg</button>`;
    }).join("");
  }
  _a_bopen(uid) {
    const b = this._bakjes().find((x) => x.uid === uid); if (!b) return;
    this.b = b;
    this._vel(`<div class="kop"><span>${schotel(b.naam)} Bakje ${b.nr}</span><button data-a="bwijzig" aria-label="Bakje wijzigen"><ha-icon icon="mdi:pencil"></ha-icon></button><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <dl class="feit"><dt>Gerecht</dt><dd>${esc(b.naam)}</dd><dt>Plek</dt><dd>${PLEK[b.plek]} ${hoofd(b.plek)}</dd>${b.datum ? `<dt>${b.plek === "vriezer" ? "Ingevroren" : "Sinds"}</dt><dd>${b.datum.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</dd>` : ""}</dl>
      <button class="knop" style="flex:none" data-a="bleeg">Bakje is leeg</button>`);
  }
  async _bak(fn, klaar) {
    if (this._bezig) return; this._bezig = true;
    try { await fn((dienst, data) => this._h.callService("todo", dienst, data, { entity_id: this.c.bakjes })); this._sluit(); this._toast(klaar); }
    catch (e) { this._toast("Niet gelukt: " + (e?.message || "geen verbinding")); }
    this._bezig = false;
  }
  _a_bleeg() { const b = this.b; this._bak((d) => d("remove_item", { item: [b.uid] }), `Bakje ${b.nr} is weer vrij`); }
  _a_bnieuw(n) { this.bf = { uid: null, naam: "", nrs: new Set([+n]), plek: "vriezer", datum: iso(vandaag()) }; this._tekenBakForm(); }
  _a_bdoe() { this.bf = { uid: null, naam: this.g.naam, nrs: new Set(), plek: "vriezer", datum: iso(vandaag()) }; this._tekenBakForm(); }
  _a_bwijzig() { const b = this.b; this.bf = { uid: b.uid, naam: b.naam, nrs: new Set([b.nr]), plek: b.plek, datum: iso(b.datum || vandaag()) }; this._tekenBakForm(); }
  _leesBakForm() { if (this.$(".bn")) { this.bf.naam = this.$(".bn").value; this.bf.datum = this.$(".bd").value; } }
  _a_bnr(n) { this._leesBakForm(); const s = this.bf.nrs; if (this.bf.uid) { s.clear(); s.add(+n); } else s.has(+n) ? s.delete(+n) : s.add(+n); this._tekenBakForm(); }
  _a_bplek(v) { this._leesBakForm(); if (this.bf.uid && v !== this.bf.plek) this.bf.datum = iso(vandaag()); this.bf.plek = v; this._tekenBakForm(); }
  _a_bkies(uid) { const g = this.ger.find((x) => x.uid === uid); if (g) { this.$(".bn").value = g.summary; this._tekenKeuze(); } }
  _tekenKeuze() {
    const q = this.$(".bn").value.trim().toLowerCase(), alle = [...(this.ger || [])].sort((a, b) => a.summary.localeCompare(b.summary, "nl")), exact = alle.some((g) => g.summary.toLowerCase() === q);
    this.$(".keuze").innerHTML = alle.filter((g) => !q || exact || g.summary.toLowerCase().includes(q)).map((g) => `<button class="chip ${g.summary.toLowerCase() === q ? "aan" : ""}" data-a="bkies" data-v="${esc(g.uid)}">${schotel(g.summary)} ${esc(g.summary)}</button>`).join("");
  }
  _tekenBakForm() {
    const f = this.bf, vol = new Set(this._bakjes().filter((b) => b.uid !== f.uid).map((b) => b.nr)), sc = this.$(".vs")?.scrollTop || 0;
    this._vel(`<div class="kop"><span>${f.uid ? "Bakje wijzigen" : "Bakje vullen"}</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div><div class="vs">
      <label>Gerecht: kies er een of typ zelf iets<input class="bn" value="${esc(f.naam)}" placeholder="Bijv. Chili con carne" maxlength="100" autocomplete="off"></label><div class="keuze"></div>
      <div><p class="hint" style="margin-bottom:8px">${f.uid ? "Nummer van het bakje" : "Welke bakjes? Je kunt er meerdere kiezen."}</p><div class="nrs">${Array.from({ length: this.c.aantal_bakjes }, (_, i) => i + 1).map((n) => `<button data-a="bnr" data-v="${n}" class="${f.nrs.has(n) ? "aan" : ""}" aria-pressed="${f.nrs.has(n)}" ${vol.has(n) ? "disabled" : ""}>${n}</button>`).join("")}</div></div>
      <div class="seg">${["vriezer", "koelkast"].map((p) => `<button data-a="bplek" data-v="${p}" class="${f.plek === p ? "aan" : ""}">${PLEK[p]} ${hoofd(p)}</button>`).join("")}</div>
      <label>${f.plek === "vriezer" ? "Ingevroren op" : "In de koelkast sinds"}<input class="bd" type="date" value="${f.datum}"></label></div>
      <button class="knop" style="flex:none" data-a="bbewaar">Opslaan</button>`);
    this.$(".vs").scrollTop = sc; this.$(".bn").addEventListener("input", () => this._tekenKeuze()); this._tekenKeuze();
  }
  _a_bbewaar() {
    this._leesBakForm(); const f = this.bf, naam = netjes(f.naam), nrs = [...f.nrs].sort((a, b) => a - b);
    if (!naam) return this._toast("Kies of typ een gerecht");
    if (!nrs.length) return this._toast("Kies minstens één bakje");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.datum)) return this._toast("Kies een datum");
    const regel = (n) => `Bakje ${n}: ${naam} (${f.plek}, ${nlDatum(f.datum)})`, due_date = iso(leesBakje({ summary: regel(1) }).tot);
    this._bak(async (d) => {
      const r = await this._h.callWS({ type: "todo/item/list", entity_id: this.c.bakjes });
      const bezet = r.items.filter((i) => i.status !== "completed" && i.uid !== f.uid).map(leesBakje).filter((b) => b && nrs.includes(b.nr));
      if (bezet.length) { this.bakItems = r.items; f.nrs.delete(bezet[0].nr); this._tekenBakForm(); throw new Error(`bakje ${bezet[0].nr} is al gevuld`); }
      if (f.uid) await d("update_item", { item: f.uid, rename: regel(nrs[0]), due_date });
      else for (const n of nrs) { await d("add_item", { item: regel(n), due_date }); f.nrs.delete(n); }
    }, `${naam} staat in bakje ${nrs.join(", ")}`);
  }

  /* ---------- timers ---------- */
  _tekenTimers() {
    const l = timers(this._h), zelf = this.$(".ktimers:not(.alletimers)"), los = this.$(".alletimers");
    this.$(".tbalk").innerHTML = l.map(timerRij).join("");
    if (los) los.innerHTML = l.map(timerRij).join("");
    if (zelf) zelf.innerHTML = this.g.timers.map((t, i) => {
      const a = l.find((x) => x.naam === t.naam);
      return a ? timerRij(a) : `<div class="tm"><span class="tn">⏲️ ${esc(t.naam)}</span><b class="tt">${klok(t.min * 60)}</b><button class="start" data-a="tstart" data-v="${i}">Start</button></div>`;
    }).join("");
    requestAnimationFrame(() => this._maat?.());
  }
  async _a_tstart(i, knop) {
    const t = this.g.timers[+i]; knop.disabled = true;
    try {
      await this._h.callService("boodschappen", "kooktimer_starten", { naam: t.naam, minuten: t.min }, undefined, true, true);
    } catch (e) { knop.disabled = false; this._toast(e?.message || "Timer starten niet gelukt"); }
  }
  _timer(wat, i) { timerActie(this._h, wat, i).catch(() => this._toast("Niet gelukt, probeer het nog eens")); }
  _a_tpauze(i) { this._timer("pauze", i); }
  _a_tstop(i) { this._timer("stop", i); }

  _a_oplijst() {
    const g = this.g; this._sluit();
    this._doe(async () => {
      await this._h.callService("boodschappen", "gerecht_op_lijst", { gerecht: g.naam, personen: g.pers, overslaan: [...g.uit].map((i) => g.ingr[i]), voorraad_meenemen: true }, undefined, true, true);
      this._toast(`${g.naam} voor ${g.pers} staat op de lijst`);
    });
  }
  _a_nieuwgerecht() { this.g = { uid: null, naam: "", basis: 4, ingr: [], stappen: [], timers: [] }; this._a_bewerk(); }
  _a_bewerk() {
    const g = this.g;
    this._vel(`<div class="kop"><span>${g.uid ? "Gerecht bewerken" : "Nieuw gerecht"}</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div><div class="vs">
      <label>Naam<input class="gn" value="${esc(g.naam)}" placeholder="Bijv. Macaroni"></label>
      <label>Recept is voor hoeveel personen?<input class="gp" type="number" inputmode="numeric" min="1" max="50" value="${g.basis}"></label>
      <label>Ingrediënten, één per regel<textarea class="gi" placeholder="500 g gehakt&#10;2 uien&#10;1 blik tomatenblokjes">${esc(g.ingr.join("\n"))}</textarea></label>
      <label>Bereiding, één stap per regel<textarea class="gb" placeholder="Snijd de uien fijn&#10;Bak het gehakt rul&#10;Kook de pasta">${esc(g.stappen.join("\n"))}</textarea></label>
      <div><p class="hint" style="margin-bottom:8px">Timers voor onderdelen, in minuten</p><div class="trijen"></div><button class="klein" data-a="tplus">+ Timer toevoegen</button></div></div>
      <div class="knoppen">${g.uid ? '<button class="knop rood" data-a="gweg">Verwijderen</button>' : ""}<button class="knop" data-a="gbewaar">Opslaan</button></div>`, true);
    this._tekenRijen(g.timers.length ? g.timers : [{ naam: "", min: "" }]);
  }
  _rijen() { return [...this.shadowRoot.querySelectorAll(".trij")].map((r) => ({ naam: netjes(r.querySelector(".tm-naam").value).replace(/:+$/, ""), min: parseFloat(r.querySelector(".tm-min").value.replace(",", ".")) || "" })); }
  _tekenRijen(l) {
    this.$(".trijen").innerHTML = l.map((t, i) => `<div class="trij"><input class="tm-naam" value="${esc(t.naam)}" placeholder="Bijv. Pasta koken" aria-label="Naam timer"><input class="tm-min" inputmode="decimal" value="${String(t.min).replace(".", ",")}" placeholder="10" aria-label="Minuten">min<button data-a="tmin" data-v="${i}" aria-label="Timer verwijderen"><ha-icon icon="mdi:close"></ha-icon></button></div>`).join("");
  }
  _a_tplus() { this._tekenRijen([...this._rijen(), { naam: "", min: "" }]); this.shadowRoot.querySelector(".trij:last-child .tm-naam").focus(); }
  _a_tmin(i) { this._tekenRijen(this._rijen().filter((_, n) => n !== +i)); }
  async _a_gbewaar() {
    const naam = netjes(this.$(".gn").value), pers = Math.min(50, Math.max(1, parseInt(this.$(".gp").value) || 4));
    const ingr = this.$(".gi").value.split("\n").map(netjes).filter(Boolean), g = this.g;
    if (!naam || !ingr.length) return this._toast("Vul een naam en minstens één ingrediënt in");
    if (this.ger.some((x) => x.uid !== g.uid && x.summary.toLowerCase() === naam.toLowerCase())) return this._toast("Er is al een gerecht met deze naam");
    const stappen = this.$(".gb").value.split("\n").map(netjes).filter(Boolean), rij = this._rijen().filter((x) => x.naam || x.min);
    if (rij.some((x) => !x.naam || !(x.min > 0) || x.min > 1440)) return this._toast("Vul bij elke timer een naam en het aantal minuten in");
    if (new Set(rij.map((x) => x.naam)).size !== rij.length) return this._toast("Geef elke timer een eigen naam");
    const description = `${pers} personen\n${ingr.join("\n")}` + (stappen.length ? `\n\nBereiding:\n${stappen.join("\n")}` : "") + (rij.length ? `\n\nTimers:\n${rij.map((x) => `${x.naam}: ${String(x.min).replace(".", ",")} min`).join("\n")}` : ""), t = { entity_id: this.c.gerechten };
    try {
      if (g.uid) await this._h.callService("todo", "update_item", { item: g.uid, ...(naam !== g.naam ? { rename: naam } : {}), description }, t);
      else await this._h.callService("todo", "add_item", { item: naam, description }, t);
      this._sluit(); this._toast(`${naam} opgeslagen`);
    } catch (e) { this._toast("Opslaan niet gelukt: " + (e?.message || "geen verbinding")); }
  }
  _a_gweg() {
    this._vel(`<div class="kop"><span>${esc(this.g.naam)} verwijderen?</span></div><p class="hint">Het gerecht en de ingrediënten verdwijnen definitief.</p>
      <div class="knoppen"><button class="knop licht" data-a="sluit">Annuleren</button><button class="knop rood" data-a="gwegja">Verwijderen</button></div>`);
  }
  async _a_gwegja() {
    try { await this._h.callService("todo", "remove_item", { item: [this.g.uid] }, { entity_id: this.c.gerechten }); this._sluit(); }
    catch (e) { this._toast("Verwijderen niet gelukt"); }
  }

  /* ---------- tekenen ---------- */
  /* ---------- kooktimers los van een gerecht, en op een dashboard zetten ---------- */
  _a_timers() {
    this._vel(`<div class="kop"><span>Kooktimers</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="vs"><div class="ktimers alletimers"></div>${startVak(MINUTEN, true)}</div>
      ${this._h.user?.is_admin ? '<div class="knoppen"><button class="knop licht" data-a="dash"><ha-icon icon="mdi:view-dashboard-outline"></ha-icon> Op een dashboard zetten</button></div>' : ""}`);
    this.$(".snel form").addEventListener("submit", (e) => { e.preventDefault(); this._a_tsnel(); });
    this._tekenTimers();
  }
  async _a_tsnel(m) {
    try { await snelStart(this.$(".snel"), this._h, m === undefined ? undefined : +m); this.shadowRoot.activeElement?.blur(); }
    catch (e) { this._toast(e?.message || "Timer starten niet gelukt"); }
  }
  async _a_dash() {
    const kop = '<div class="kop"><span>Timers op een dashboard</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>';
    this._vel(`${kop}<p class="hint">Dashboards laden…</p>`);
    let l = [];
    try {
      const alle = await this._h.callWS({ type: "lovelace/dashboards/list" });
      const paden = [...alle.filter((d) => d.mode === "storage").map((d) => ({ pad: d.url_path, naam: d.title }))];
      if (!alle.some((d) => d.url_path === "lovelace")) paden.unshift({ pad: null, naam: "Overzicht" });
      const uit = await Promise.all(paden.map(async (d) => {
        try {
          const c = await this._h.callWS({ type: "lovelace/config", url_path: d.pad, force: false });
          return (c.views || []).map((v, i) => ({ ...d, i, v, tab: v.title || (c.views.length > 1 ? `Weergave ${i + 1}` : "") }))
            .filter(({ v }) => !v.strategy && v.type !== "panel");
        } catch { return []; } // automatisch dashboard: daar is niets om aan te passen
      }));
      l = uit.flat();
    } catch (e) { return this._toast("Dashboards laden niet gelukt"); }
    if (!this.$(".vel")) return;
    this.da = { l, kies: l.length === 1 ? 0 : -1, plek: "boven", soort: "knoppen" };
    if (!l.length) return this._vel(`${kop}<p class="hint">Je hebt nog geen dashboard dat aangepast kan worden. Een automatisch dashboard moet je eerst zelf overnemen: open het, tik op het potlood en kies ervoor om het zelf te beheren.</p><div class="knoppen"><button class="knop" data-a="sluit">Oké</button></div>`);
    this._vel(`${kop}<div class="vs"><h4>Welk dashboard?</h4><div class="keuze dlijst"></div>
      <h4>Wat wil je zien?</h4><div class="seg dsoort"><button data-a="dsoort" data-v="knoppen">Met startknoppen</button><button data-a="dsoort" data-v="lopend">Alleen als er een loopt</button></div>
      <h4>Waar?</h4><div class="seg dplek"><button data-a="dplek" data-v="boven">Bovenaan</button><button data-a="dplek" data-v="onder">Onderaan</button></div></div>
      <div class="knoppen"><button class="knop" data-a="dzet">Toevoegen</button></div>`);
    this._tekenDash();
  }
  _tekenDash() {
    const d = this.da;
    this.$(".dlijst").innerHTML = d.l.map((x, i) => `<button class="chip ${i === d.kies ? "aan" : ""}" data-a="dkies" data-v="${i}">${esc(x.naam)}${x.tab ? " · " + esc(x.tab) : ""}</button>`).join("");
    this.shadowRoot.querySelectorAll(".dsoort button").forEach((b) => b.classList.toggle("aan", b.dataset.v === d.soort));
    this.shadowRoot.querySelectorAll(".dplek button").forEach((b) => b.classList.toggle("aan", b.dataset.v === d.plek));
    this.$("[data-a=dzet]").disabled = d.kies < 0;
  }
  _a_dkies(i) { this.da.kies = +i; this._tekenDash(); }
  _a_dsoort(v) { this.da.soort = v; this._tekenDash(); }
  _a_dplek(v) { this.da.plek = v; this._tekenDash(); }
  async _a_dzet() {
    const d = this.da, x = d.l[d.kies], knop = this.$("[data-a=dzet]"); knop.disabled = true;
    try {
      // opnieuw lezen, zodat een wijziging van iemand anders niet verloren gaat
      const c = await this._h.callWS({ type: "lovelace/config", url_path: x.pad, force: true }), v = c.views?.[x.i];
      if (!v || v.title !== x.v.title || v.path !== x.v.path) throw new Error("Dit dashboard is net gewijzigd, probeer het opnieuw");
      if (JSON.stringify(v).includes('"custom:kooktimers-card"')) { knop.disabled = false; return this._toast("De kooktimers staan al op dit dashboard"); }
      const kaart = { type: "custom:kooktimers-card", titel: "Kooktimers", starten: d.soort === "knoppen", verbergen: d.soort === "lopend" };
      const nieuw = JSON.parse(JSON.stringify(c)), w = nieuw.views[x.i], bij = d.plek === "boven" ? "unshift" : "push";
      if (w.type === "sections" || w.sections) (w.sections ||= [])[bij]({ type: "grid", cards: [kaart] });
      else (w.cards ||= [])[bij](kaart);
      await this._h.callWS({ type: "lovelace/config/save", url_path: x.pad, config: nieuw });
      this._naar = `/${x.pad || "lovelace"}/${x.v.path || x.i}`;
      this._vel(`<div class="kop"><span>Toegevoegd</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
        <p class="hint">De kooktimers staan op ${esc(x.naam)}${x.tab ? " · " + esc(x.tab) : ""}. ${d.soort === "lopend" ? "Je ziet ze zodra er een timer loopt. " : ""}Verplaatsen of verwijderen doe je daar met het potlood.</p>
        <div class="knoppen"><button class="knop licht" data-a="sluit">Klaar</button><button class="knop" data-a="dnaar">Bekijken</button></div>`);
    } catch (e) { knop.disabled = false; this._toast("Niet gelukt: " + (e?.message || "geen verbinding")); }
  }
  _a_dnaar() { this._sluit(); history.pushState(null, "", this._naar); window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } })); }

  _vel(h, breed) { this.$(".dlg").innerHTML = `<div class="laag"><div class="vel ${breed ? "breed" : ""}" role="dialog" aria-modal="true">${h}</div></div>`; }
  _sluit() { this.$(".dlg").innerHTML = ""; }
  _a_sluit() { this._sluit(); }

  _tekenLijst() {
    if (!this.items) return;
    const st = (i) => this.tijdelijk[i.uid] || i.status;
    const open = this.items.filter((i) => st(i) !== "completed"), mand = this.items.filter((i) => st(i) === "completed");
    this.$(".t-lijst").textContent = open.length ? `Lijst (${open.length})` : "Lijst";
    const tot = this.items.length, pct = tot ? Math.round((mand.length / tot) * 100) : 0;
    this.$(".vg").hidden = !tot;
    this.$(".vg-t").textContent = pct === 100 ? "🎉 Alles in je mandje" : `${mand.length} van ${tot} in je mandje`;
    this.$(".vg-p").textContent = pct + "%"; this.$(".vg i").style.width = pct + "%"; this.$(".vg p").setAttribute("aria-valuenow", pct);
    const rij = (i) => {
      const p = ontleed(i.summary), k = st(i) === "completed";
      return `<div class="rij ${k ? "klaar" : ""}"><button class="vink" data-a="vink" data-v="${esc(i.uid)}" role="checkbox" aria-checked="${k}"><span class="bol">${k ? '<ha-icon icon="mdi:check"></ha-icon>' : ""}</span><span class="em" aria-hidden="true">${herken(p.naam).e}</span><span class="nm">${esc(hoofd(p.naam))}</span><span class="hv">${hoeveel(p.n, p.e)}</span></button><button class="meer" data-a="wijzig" data-v="${esc(i.uid)}" aria-label="${esc(i.summary)} wijzigen"><ha-icon icon="mdi:dots-vertical"></ha-icon></button></div>`;
    };
    const gr = [...AFD, OVERIG].map(() => []);
    open.forEach((i) => gr[herken(ontleed(i.summary).naam).a].push(i));
    let h = this._volgorde().map((n) => { const g = gr[n]; if (!g.length) return ""; const a = AFD[n] || OVERIG; return `<h3><span>${a.e} ${esc(a.n)}</span></h3><div class="groep">${g.map(rij).join("")}</div>`; }).join("");
    if (!open.length) h = `<div class="leeg"><span class="em">${mand.length ? "🎉" : "🛒"}</span>${mand.length ? "Je hebt alles." : "Je lijst is leeg.<br>Typ iets hierboven of kies een gerecht."}</div>`;
    if (mand.length) h += `<h3><span>🧺 In je mandje (${mand.length})</span><button class="klein" data-a="leeg">Klaar met winkelen</button></h3><div class="groep">${mand.map(rij).join("")}</div>`;
    this.$(".lijst").innerHTML = h + `<button class="klein routeknop" data-a="route">↕ Looproute instellen</button>`;
  }
  _tekenKies() {
    const q = this.$(".veld").value.trim().toLowerCase(), kaal = ontleed(q).naam.toLowerCase(), oud = this.$(".chips")?.scrollLeft || 0;
    const open = (this.items || []).filter((i) => i.status !== "completed").map((i) => ontleed(i.summary));
    const hv = q ? q.slice(0, q.length - kaal.length) : "";
    const tegels = (l) => `<div class="tegels">${l.map((p) => {
      const o = open.find((x) => zelfde(x.naam, p));
      return `<button class="tegel ${o ? "op" : ""}" data-a="tegel" data-v="${esc(hv + p)}"><span class="em" aria-hidden="true">${herken(p).e}</span>${esc(hoofd(p))}${o ? `<b>${hoeveel(o.n, o.e) || "✓"}</b>` : ""}</button>`;
    }).join("")}</div>`;
    let h;
    if (q) {
      const w = kaal.split(/\s+/), score = (p) => (p === kaal ? 0 : p.startsWith(kaal) ? 1 : p.includes(" " + w[0]) ? 2 : 3);
      const l = ALLES.filter((p) => w.every((x) => p.includes(x))).sort((a, b) => score(a) - score(b) || a.length - b.length).slice(0, 60);
      h = `<div class="tegels" style="margin-bottom:8px"><button class="tegel nieuw" data-a="nieuw">“${esc(q)}” toevoegen</button></div>` + tegels(l);
    } else {
      const chips = [{ i: -1, n: "Favorieten", e: "⭐" }, { i: -2, n: "Vaste voorraad", e: "🏠" }, ...this._volgorde().filter((i) => AFD[i]).map((i) => ({ i, ...AFD[i] }))];
      h = `<div class="chips">${chips.map((a) => `<button class="chip ${this.cat === a.i ? "aan" : ""}" data-a="cat" data-v="${a.i}">${a.e} ${esc(a.n)}</button>`).join("")}</div>`
        + (this.cat === -2 ? this._kiesVoorraad(tegels) : AFD[this.cat] ? AFD[this.cat].groepen.map(([g, l]) => `<h3><span>${esc(g)}</span></h3>${tegels(l)}`).join("") : this._kiesFavorieten(tegels));
    }
    this.$(".kies").innerHTML = h;
    if (this.$(".chips")) this.$(".chips").scrollLeft = oud;
  }
  _tekenGerechten() {
    const l = [...(this.ger || [])].sort((a, b) => a.summary.localeCompare(b.summary, "nl"));
    this.$(".gerechten").innerHTML = l.map((g) => { const r = this._lees(g); return `<button class="gerecht" data-a="open" data-v="${esc(g.uid)}"><span class="em" aria-hidden="true">${schotel(g.summary)}</span><span>${esc(g.summary)}<small>${r.ingr.length} ingrediënten${r.stappen.length ? " · met recept" : ""}</small></span></button>`; }).join("")
      + `<button class="gerecht plus" data-a="nieuwgerecht"><ha-icon icon="mdi:plus"></ha-icon>Nieuw gerecht</button><button class="gerecht plus" data-a="timers"><ha-icon icon="mdi:timer-outline"></ha-icon>Kooktimer</button>`;
  }
}
class KooktimersCard extends HTMLElement {
  setConfig(c) {
    this.c = c || {};
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("click", (e) => {
        const b = e.target.closest("[data-a]"), a = b?.dataset.a;
        if (a === "tstop" || a === "tpauze") this._doe(timerActie(this._h, a === "tstop" ? "stop" : "pauze", b.dataset.v));
        if (a === "tsnel") this._doe(snelStart(this.shadowRoot, this._h, +b.dataset.v));
        if (a === "tanders") { const f = this.shadowRoot.querySelector(".snel form"); f.hidden = !f.hidden; if (!f.hidden) f.querySelector("input").focus(); }
      });
    }
    const vak = this.c.starten || this.c.titel;
    this.shadowRoot.innerHTML = `<style>${TCSS}:host{display:block}:host([hidden]){display:none}ha-card{padding:14px 16px;display:grid;gap:12px}h3{margin:0;font-size:18px;font-weight:500;color:var(--primary-text-color)}.k{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));color:var(--primary-text-color)}.k:empty{display:none}.tm{min-height:68px}.tm .tn{font-size:18px}.tm .tt{font-size:30px}ha-card .tm:not(.klaar){background:var(--secondary-background-color)}.geen{margin:0;color:var(--secondary-text-color);font-size:14px}</style>
      ${vak ? "<ha-card>" : ""}${this.c.titel ? `<h3>${esc(this.c.titel)}</h3>` : ""}<div class="k"></div><p class="geen" hidden>Er lopen geen kooktimers</p>${this.c.starten ? startVak(leesMinuten(this.c.minuten)) : ""}${vak ? "</ha-card>" : ""}`;
    this.shadowRoot.querySelector(".snel form")?.addEventListener("submit", (e) => { e.preventDefault(); this._doe(snelStart(this.shadowRoot, this._h)); });
    this._sein = null; if (this._h) this.hass = this._h;
  }
  _doe(p) { p.catch((e) => this.dispatchEvent(new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: { message: e?.message || "Niet gelukt" } }))); }
  set hass(h) {
    this._h = h; if (!this.c) return;
    const n = sein(h); if (n === this._sein) return;
    this._sein = n; this._aantal = timers(h).length;
    this.shadowRoot.querySelector(".k").innerHTML = timers(h).map(timerRij).join("");
    this._zicht();
  }
  set preview(v) { this._preview = v; if (this.c) this._zicht(); }
  _zicht() { // in de bewerkstand altijd zichtbaar, anders kun je de kaart niet terugvinden
    const weg = !!this.c.verbergen && !this._aantal && !this._preview;
    this.shadowRoot.querySelector(".geen").hidden = !!this._aantal || !!this.c.starten;
    if (weg === this.hidden) return;
    this.hidden = weg; this.style.display = weg ? "none" : "";
    this.dispatchEvent(new CustomEvent("card-visibility-changed", { bubbles: true, composed: true, detail: { value: !weg } }));
  }
  connectedCallback() {
    const start = () => { if (!INFO && this._h) laadInfo(this._h).then(() => (this.hass = this._h)).catch(() => {}); };
    start(); let n = 0;
    this._tik = setInterval(() => { if (!this._h) return; if (INFO) tik(this.shadowRoot, this._h); else if (n++ % 5 === 0) start(); }, 1000);
  }
  disconnectedCallback() { clearInterval(this._tik); }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
  static getStubConfig() { return { titel: "Kooktimers", starten: true, verbergen: false }; }
  static getConfigForm() {
    const naam = { titel: "Titel", starten: "Knoppen om een timer te starten", minuten: "Minuten op de knoppen", verbergen: "Verbergen als er geen timer loopt" };
    const uitleg = { minuten: "Bijvoorbeeld: 3, 5, 10, 15", verbergen: "In de bewerkstand blijft de kaart wel zichtbaar." };
    return {
      schema: [{ name: "titel", selector: { text: {} } }, { name: "starten", selector: { boolean: {} } }, { name: "minuten", selector: { text: {} } }, { name: "verbergen", selector: { boolean: {} } }],
      computeLabel: (x) => naam[x.name], computeHelper: (x) => uitleg[x.name],
    };
  }
}
if (!customElements.get("kooktimers-card")) customElements.define("kooktimers-card", KooktimersCard);
const metDeel2 = () => {
  if (!window.BOODSCHAPPEN_DEEL2 || customElements.get("boodschappen-card")) return;
  window.BOODSCHAPPEN_DEEL2(BoodschappenCard, { esc, hoofd, netjes, ontleed, zelfde, herken, schotel, leesBakje, PLEK, vandaag, iso, kort, OVERIG, plat, afd: () => AFD, alles: () => ALLES });
  customElements.define("boodschappen-card", BoodschappenCard);
};
window.addEventListener("boodschappen-deel2", metDeel2); metDeel2();
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "boodschappen-card")) window.customCards.push(
  { type: "boodschappen-card", name: "Boodschappen", description: "Boodschappenlijst, gerechten, planning en bakjes" },
  { type: "kooktimers-card", name: "Kooktimers", preview: true, description: "Lopende kooktimers, met knoppen om er een te starten",
    // Home Assistant stelt deze kaart voor als je een kooktimer-entiteit kiest
    getEntitySuggestion: (h, id) => h.entities?.[id]?.platform === "boodschappen" && id.startsWith("sensor.") ? { config: { type: "custom:kooktimers-card", ...KooktimersCard.getStubConfig() } } : null });
