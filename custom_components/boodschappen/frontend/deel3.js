/* Boodschappen-kaart deel 3: stap voor stap koken, klaar met koken, foto's en sterren, recept van een link, terugkerende boodschappen en reservekopie */
window.BOODSCHAPPEN_DEEL3 = (Card, H) => {
const { esc, hoofd, netjes, ontleed, hoeveel, zelfde, herken, schotel, fotoUrl, sterren, timers, timerRij, PLEK, vandaag, iso } = H;
const KOP = (t) => `<div class="kop"><span>${t}</span><button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>`;
const vanIso = (s) => { const [j, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(j, m - 1, d); };
const geleden = (s) => {
  const n = Math.round((vandaag() - vanIso(s)) / 864e5);
  return n <= 0 ? "vandaag" : n === 1 ? "gisteren" : n < 14 ? `${n} dagen geleden` : n < 60 ? `${Math.round(n / 7)} weken geleden` : n < 730 ? `${Math.round(n / 30.4)} maanden geleden` : `${Math.floor(n / 365)} jaar geleden`;
};
const link = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x : null; } catch { return null; } };

/* ---------- welke ingrediënten en timers horen bij een stap ---------- */
const stam = (w) => w.toLowerCase().replace(/[^a-zà-ÿ]/g, "").replace(/(en|e|s|t)$/, "").replace(/([aeou])\1/g, "$1").replace(/([^aeiou])\1$/, "$1").replace(/v$/, "f").replace(/z$/, "s");
const STOP = new Set(["vers", "verse", "gerookt", "geraspte", "grote", "kleine", "rode", "witte", "gele", "groene", "bruine", "zwarte", "italiaanse", "fijne", "halfvolle", "volle", "magere", "met", "van", "voor", "uit", "het", "een", "wat", "zak", "naar", "smaak"]);
const woorden = (t) => t.split(/[\s,.;:()/\-]+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()));
const bijStap = (naam, stap) => {
  const s = woorden(stap).map((w) => [w.toLowerCase(), stam(w)]);
  return woorden(naam).some((w) => { const k = w.toLowerCase(), t = stam(w); return s.some(([a, b]) => b === t || (a.length > 4 && (k.endsWith(a) || (k.startsWith(a) && /^(blokjes|stukjes|reepjes|plakjes|roosjes|filets?|blaadjes|teentjes)$/.test(k.slice(a.length))))) || (k.length > 4 && a.endsWith(k))); });
};
const TIJD = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|à|tot)\s*\d+(?:[.,]\d+)?)?\s*(minuten|minuut|min\b|uren|uur)|(anderhalf uur|half uur|half uurtje|kwartier)/gi;
const tijden = (tekst) => [...tekst.matchAll(TIJD)].map((m) => (m[3] ? { "anderhalf uur": 90, kwartier: 15 }[m[3].toLowerCase()] || 30 : parseFloat(m[1].replace(",", ".")) * (/^u/i.test(m[2]) ? 60 : 1))).filter((n) => n > 0 && n <= 1440);
/* zet elke timer van het gerecht bij de stap die er het meest op lijkt */
function verdeelTimers(g) {
  const uit = g.stappen.map(() => []), los = [];
  g.timers.forEach((t) => {
    const w = woorden(t.naam).map(stam); let beste = -1, score = 0;
    g.stappen.forEach((s, i) => { const x = new Set(woorden(s).map(stam)), n = w.filter((y) => x.has(y)).length + (tijden(s).includes(t.min) ? 1.5 : 0); if (n > score) { score = n; beste = i; } });
    (beste < 0 ? los : uit[beste]).push(t);
  });
  g.stappen.forEach((s, i) => { [...new Set(tijden(s))].forEach((min) => { if (!uit[i].some((t) => t.min === min)) uit[i].push({ naam: `${g.naam}, stap ${i + 1}`, min }); }); });
  return { uit, los };
}
/* maak een foto kleiner voor het versturen; lukt dat niet, stuur dan het origineel */
function verklein(bestand) {
  return new Promise((klaar) => {
    const url = URL.createObjectURL(bestand), b = new Image(), stop = (x) => { URL.revokeObjectURL(url); klaar(x || bestand); };
    b.onerror = () => stop(); b.onload = () => {
      try {
        const f = Math.min(1, 1600 / Math.max(b.naturalWidth, b.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(b.naturalWidth * f); c.height = Math.round(b.naturalHeight * f);
        c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); c.toBlob(stop, "image/jpeg", 0.88);
      } catch { stop(); }
    };
    b.src = url;
  });
}
const HERHAAL = [["1w", "Elke week"], ["2w", "2 weken"], ["3w", "3 weken"], ["4w", "4 weken"], ["1m", "Elke maand"], ["2m", "2 maanden"], ["3m", "3 maanden"]];
const HTEKST = { "1w": "Elke week", "2w": "Om de 2 weken", "3w": "Om de 3 weken", "4w": "Om de 4 weken", "1m": "Elke maand", "2m": "Om de 2 maanden", "3m": "Om de 3 maanden" };
const leesHerhaal = (r) => { const m = r.match(/^(.+):\s*(\d{1,3})([dwm])(\d{1,2})?\s+(\d{4}-\d{2}-\d{2})$/); return m && { naam: m[1].trim(), om: m[2] + m[3], datum: m[5], regel: r }; };

Card.extraCss += `
.gerecht.foto{padding:0;overflow:hidden;justify-content:flex-start;gap:0}
.gerecht img{display:block;width:100%;height:104px;object-fit:cover}.wide .gerecht img{height:140px}
.gerecht.foto>span:last-child{padding:10px 14px 12px}
.ster{color:#f5a623;letter-spacing:1px}
.gerecht .ster{display:block;font-size:14px;margin-top:4px;font-weight:400}
.sorteer{position:static;padding-bottom:12px}
.onder{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:22px}
.infovak{display:grid;gap:8px}.infovak img{display:block;width:100%;max-height:240px;object-fit:cover;border-radius:16px}
.ibalk{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:14px;color:var(--secondary-text-color)}
.ibalk .klein{margin-left:auto;background:var(--primary-background-color)}.ibalk a{color:var(--primary-color);padding:10px 0}
.sters{display:flex}.sters button{width:44px;height:44px;font-size:28px;line-height:1;color:var(--rand)}.sters button.aan{color:#f5a623}
.kook{position:absolute;inset:0;z-index:6;background:var(--card-background-color);display:flex;flex-direction:column;padding:12px 16px calc(16px + env(safe-area-inset-bottom));gap:12px}
.kook .kop{font-size:17px}.kook .kop small{font-weight:400;color:var(--secondary-text-color);display:block;font-size:14px}
.kook .vgk{height:6px;border-radius:3px;background:var(--rand);overflow:hidden;flex:none}.kook .vgk i{display:block;height:100%;background:var(--accent);transition:width .3s}
.kloopt{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));flex:none}.kloopt:empty{display:none}
.kloopt .tm:not(.klaar){background:var(--primary-background-color)}
.kstap{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:22px;padding:8px 0}
.kstap .txt{font-size:26px;line-height:1.4;margin:auto 0 0;overflow-wrap:anywhere}.wide .kstap .txt{font-size:38px;line-height:1.35}
.kstap .bijst{margin:0 0 auto;display:grid;gap:18px}
.kingr{display:flex;flex-wrap:wrap;gap:8px}.kingr span{padding:10px 16px;border-radius:22px;background:var(--primary-background-color);font-size:17px}.wide .kingr span{font-size:20px}
.ktim{display:flex;flex-wrap:wrap;gap:8px}.ktim button{min-height:54px;padding:8px 20px;border-radius:27px;border:2px solid var(--accent);font-size:17px;font-weight:500;text-align:left}
.ktim button:disabled{opacity:.45;cursor:default}
.kook .knop{height:64px;border-radius:32px;font-size:19px}.kook .knop.licht{flex:0 1 auto;padding:0 26px}
.bakkeuze{margin:0;font-size:16px;line-height:1.5}
.hrij{display:flex;align-items:center;gap:12px;min-height:56px;border-top:1px solid var(--rand);padding:0 4px 0 14px}.hrij:first-child{border-top:0}
.hrij .nm small{display:block;font-size:13px;color:var(--secondary-text-color)}.hrij button{width:48px;height:48px;color:var(--secondary-text-color);flex:none}
.hlijst{border:1px solid var(--rand);border-radius:14px}.hlijst:empty{display:none}
.krij{display:flex;align-items:center;gap:8px;min-height:56px;border-top:1px solid var(--rand);padding:6px 14px;font-size:16px}.krij:first-child{border-top:0}.krij .klein{background:var(--primary-background-color)}
`;

const basis = { sluit: Card.prototype._sluit, tekenTimers: Card.prototype._tekenTimers, tekenLijst: Card.prototype._tekenLijst, bewerk: Card.prototype._a_bewerk, tab: Card.prototype._a_tab, weg: Card.prototype.disconnectedCallback, vel: Card.prototype._vel };
Object.assign(Card.prototype, {
  /* ---------- rechtstreeks naar een scherm, bijvoorbeeld vanaf een dashboardkaart ---------- */
  _naarDoel() {
    if (!this._doel || !this.ger || !this.bakItems) return;
    const [wat, v, pers] = this._doel; this._doel = null;
    if (wat === "dag" && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const d = vanIso(v); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); this.wk = d; this._laadPlan(); this._a_pnieuw(v); }
    if (wat === "klaar") { this.g = null; this._klaarVoor(v); }
    if (wat === "koken" || wat === "open") {
      const g = this.ger.find((x) => x.uid === v); if (!g) return;
      this._a_open(g.uid); if (+pers > 0) this.g.pers = Math.min(50, +pers);
      if (wat === "koken") this.g.tab = "koken"; this._tekenGerecht();
    }
  },

  /* ---------- gerechten: foto, sterren en sorteren ---------- */
  _a_tab(v) { basis.tab.call(this, v); if (v === "gerechten") this._laadLaatst(); },
  async _laadLaatst() {
    try { this.laatst = await this._h.callWS({ type: "boodschappen/laatst_gegeten" }); if (this.tab === "gerechten") this._tekenGerechten(); } catch { /* sorteren kan ook zonder */ }
  },
  _sorteer() { if (!this._srt) { try { this._srt = localStorage.getItem("boodschappen-sorteer"); } catch { /* mag niet van de browser */ } } return this._srt || "az"; },
  _a_sorteer(v) { this._srt = v; try { localStorage.setItem("boodschappen-sorteer", v); } catch { /* dan alleen voor nu */ } this._tekenGerechten(); this.$(".gerechten").closest(".scroll").scrollTop = 0; },
  _tekenGerechten() {
    const s = this._sorteer(), laatst = (g) => (this.laatst || {})[g.summary.toLowerCase().trim()] || "";
    const l = (this.ger || []).map((g) => ({ g, r: this._lees(g) })).sort((a, b) => (s === "beste" ? (b.r.info.sterren || 0) - (a.r.info.sterren || 0) : s === "lang" ? (laatst(a.g) < laatst(b.g) ? -1 : laatst(a.g) > laatst(b.g) ? 1 : 0) : 0) || a.g.summary.localeCompare(b.g.summary, "nl"));
    const vak = this.$(".gerechten"), pag = vak.parentElement;
    let kop = pag.querySelector(".sorteer"), onder = pag.querySelector(".onder");
    if (!kop) { vak.insertAdjacentHTML("beforebegin", '<div class="chips sorteer"></div>'); vak.insertAdjacentHTML("afterend", '<div class="onder"></div>'); kop = pag.querySelector(".sorteer"); onder = pag.querySelector(".onder"); }
    kop.hidden = l.length < 4; kop.style.display = kop.hidden ? "none" : "";
    kop.innerHTML = [["az", "A tot Z"], ["beste", "★ Beste eerst"], ["lang", "Lang niet gegeten"]].map(([v, t]) => `<button class="chip ${v === s ? "aan" : ""}" data-a="sorteer" data-v="${v}" aria-pressed="${v === s}">${t}</button>`).join("");
    vak.innerHTML = l.map(({ g, r }) => {
      const f = fotoUrl(r.info.foto), sub = s === "lang" ? (laatst(g) ? hoofd(geleden(laatst(g))) : "Nog niet gegeten") : `${r.ingr.length} ingrediënten${r.stappen.length ? " · met recept" : ""}`;
      return `<button class="gerecht ${f ? "foto" : ""}" data-a="open" data-v="${esc(g.uid)}">${f ? `<img src="${f}" alt="" loading="lazy">` : `<span class="em" aria-hidden="true">${schotel(g.summary)}</span>`}<span>${esc(g.summary)}<small>${sub}</small>${r.info.sterren ? `<span class="ster" role="img" aria-label="${r.info.sterren} van 5 sterren">${sterren(r.info.sterren)}</span>` : ""}</span></button>`;
    }).join("")
      + `<button class="gerecht plus" data-a="nieuwgerecht"><ha-icon icon="mdi:plus"></ha-icon>Nieuw gerecht</button><button class="gerecht plus" data-a="vanlink"><ha-icon icon="mdi:link-variant"></ha-icon>Recept van een link</button><button class="gerecht plus" data-a="timers"><ha-icon icon="mdi:timer-outline"></ha-icon>Kooktimer</button>`;
    vak.querySelectorAll("img").forEach((i) => (i.onerror = () => { const t = i.closest(".gerecht"); t?.classList.remove("foto"); i.outerHTML = '<span class="em" aria-hidden="true">🍽️</span>'; }));
    onder.innerHTML = this._h?.user?.is_admin ? '<button class="klein" data-a="kopie">Reservekopie</button>' : "";
  },
  _infoTekst(g) { // bewaar foto, sterren en bron als het recept wordt aangepast
    const oud = (this.ger || []).find((x) => x.uid === g.uid), i = oud ? this._lees(oud).info : g.info || {};
    const l = [["Foto", i.foto], ["Sterren", i.sterren], ["Gegeten", i.gegeten], ["Bron", i.bron]].filter((x) => x[1]).map((x) => `${x[0]}: ${x[1]}`);
    return l.length ? `\n\nInfo:\n${l.join("\n")}` : "";
  },
  _sters(n, actie) { return `<div class="sters" role="group" aria-label="Beoordeling">${[1, 2, 3, 4, 5].map((i) => `<button data-a="${actie}" data-v="${i}" class="${i <= n ? "aan" : ""}" aria-label="${i} ${i === 1 ? "ster" : "sterren"}" aria-pressed="${i === n}">★</button>`).join("")}</div>`; },
  _infoVak(g) {
    const f = fotoUrl(g.info.foto), l = this.laatst?.[g.naam.toLowerCase().trim()] || g.info.gegeten, b = link(g.info.bron);
    return `<div class="infovak">${f ? `<img src="${f}" alt="Foto van ${esc(g.naam)}">` : ""}<div class="ibalk">${this._sters(g.info.sterren || 0, "gster")}${l ? `<span>Laatst gegeten: ${geleden(l)}</span>` : ""}<button class="klein" data-a="gfoto">📷 ${f ? "Andere foto" : "Foto toevoegen"}</button>${f ? '<button class="klein" style="margin:0" data-a="gfotoweg">Foto weg</button>' : ""}${b ? `<a href="${esc(b.href)}" target="_blank" rel="noopener noreferrer">Recept op ${esc(b.hostname.replace(/^www\./, ""))}</a>` : ""}</div></div>`;
  },
  async _info(velden) {
    const g = this.g;
    try {
      await this._h.callWS({ type: "boodschappen/gerecht_info", uid: g.uid, ...velden });
      if ("sterren" in velden) g.info.sterren = velden.sterren; if ("foto" in velden) g.info.foto = velden.foto;
      if (this.g === g && this.$(".infovak")) this._tekenGerecht();
    } catch (e) { this._toast("Opslaan niet gelukt: " + (e?.message || "geen verbinding")); }
  },
  _a_gster(n) { this._info({ sterren: +n === this.g.info.sterren ? 0 : +n }); },
  _a_gfotoweg() { this._info({ foto: null }); },
  _a_gfoto(_, knop) {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
    i.onchange = async () => {
      if (!i.files[0]) return; knop.disabled = true; knop.textContent = "Bezig…";
      try {
        const r = await this._h.fetchWithAuth("/api/boodschappen/foto", { method: "POST", body: await verklein(i.files[0]) }), j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || "probeer een andere foto");
        await this._info({ foto: j.naam });
      } catch (e) { this._toast("Foto toevoegen niet gelukt: " + (e?.message || "geen verbinding")); if (this.$(".infovak")) this._tekenGerecht(); }
    };
    i.click();
  },

  /* ---------- stap voor stap koken ---------- */
  _a_kstart() { const g = this.g; this.k = { g, i: Math.max(0, g.stappen.findIndex((_, i) => !g.af.has(i))), t: verdeelTimers(g) }; this._tekenKook(); this._schermAan(); },
  _tekenKook() {
    const { g, i, t } = this.k, n = g.stappen.length, stap = g.stappen[i], loopt = new Set(timers(this._h).map((x) => x.naam));
    const ingr = g.ingr.map((r) => { const p = ontleed(r); return { ...p, n: p.n == null ? null : (p.n * g.pers) / g.basis }; }).filter((p) => bijStap(p.naam, stap));
    const knop = (x) => `<button data-a="ktimer" data-v="${x.min}" data-n="${esc(x.naam)}" ${loopt.has(x.naam) ? "disabled" : ""}>⏲️ ${x.naam.startsWith(g.naam + ", stap") ? "" : esc(x.naam) + ", "}${String(x.min).replace(".", ",")} min${loopt.has(x.naam) ? " loopt" : ""}</button>`;
    const tim = [...t.uit[i], ...(i === n - 1 ? t.los : [])];
    this.$(".dlg").innerHTML = `<div class="kook" role="dialog" aria-modal="true" aria-label="Stap voor stap koken"><div class="kop"><span>${schotel(g.naam)} ${esc(g.naam)}<small>Stap ${i + 1} van ${n}, voor ${g.pers} ${g.pers === 1 ? "persoon" : "personen"}</small></span><button data-a="kterug" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="vgk"><i style="width:${((i + 1) / n) * 100}%"></i></div><div class="kloopt"></div>
      <div class="kstap"><p class="txt" aria-live="polite">${esc(stap)}</p><div class="bijst">${ingr.length ? `<div class="kingr">${ingr.map((p) => `<span>${herken(p.naam).e} ${esc([hoeveel(p.n, p.e), p.naam].filter(Boolean).join(" "))}</span>`).join("")}</div>` : ""}${tim.length ? `<div class="ktim">${tim.map(knop).join("")}</div>` : ""}</div></div>
      <div class="knoppen">${i ? '<button class="knop licht" data-a="kstap" data-v="-1">Vorige</button>' : ""}<button class="knop" ${i < n - 1 ? 'data-a="kstap" data-v="1">Volgende' : 'data-a="klaar">Klaar met koken'}</button></div></div>`;
    this._kookTimers();
  },
  _kookTimers() { const b = this.$(".kloopt"); if (b) b.innerHTML = timers(this._h).map(timerRij).join(""); },
  _tekenTimers() {
    basis.tekenTimers.call(this); if (!this.k || !this.$(".kook")) return;
    const s = timers(this._h).map((x) => x.naam).join("|"); if (s !== this.k.lopend) { this.k.lopend = s; const y = this.$(".kstap").scrollTop; this._tekenKook(); this.$(".kstap").scrollTop = y; } else this._kookTimers();
  },
  _a_kstap(d) { const k = this.k; if (+d > 0) k.g.af.add(k.i); else k.g.af.delete(k.i - 1); k.i = Math.min(k.g.stappen.length - 1, Math.max(0, k.i + +d)); this._tekenKook(); },
  _a_kterug() { this._sluit(); this.g.tab = "koken"; this._tekenGerecht(); },
  async _a_ktimer(min, knop) {
    knop.disabled = true;
    try { await this._h.callService("boodschappen", "kooktimer_starten", { naam: knop.dataset.n, minuten: +min }, undefined, false); }
    catch (e) { knop.disabled = false; this._toast(e?.message || "Timer starten niet gelukt"); }
  },
  /* het scherm blijft aan zolang je kookt, als het apparaat dat toestaat (alleen via https) */
  async _schermAan() {
    if (!navigator.wakeLock || !this.k || this._wl) return;
    this._zichtbaar ||= () => { if (document.visibilityState === "visible" && this.k) this._schermAan(); };
    document.addEventListener("visibilitychange", this._zichtbaar);
    try { const w = await navigator.wakeLock.request("screen"); if (!this.k) return void w.release(); this._wl = w; w.addEventListener("release", () => { if (this._wl === w) this._wl = null; }); } catch { /* bijvoorbeeld bij een bijna lege batterij */ }
  },
  _schermUit() { this.k = null; if (this._zichtbaar) document.removeEventListener("visibilitychange", this._zichtbaar); this._wl?.release().catch(() => {}); this._wl = null; },
  _sluit() { if (this.k) this._schermUit(); basis.sluit.call(this); },
  _vel(h, breed) { if (this.k) this._schermUit(); basis.vel.call(this, h, breed); },
  disconnectedCallback() { if (this.k) this._schermUit(); if (this.$(".kook")) basis.sluit.call(this); basis.weg.call(this); },

  /* ---------- klaar met koken: porties die over zijn in vrije bakjes ---------- */
  _a_klaar() { this._klaarVoor(this.g.naam); },
  _klaarVoor(naam) {
    const g = this._gerecht(naam);
    this.kf = { naam, uid: g?.uid, sterren: (g && this._lees(g).info.sterren) || 0, oud: (g && this._lees(g).info.sterren) || 0, vr: 0, ko: 0, eigen: null }; this._tekenKlaar();
  },
  _vrijeBakjes() { const vol = new Set(this._bakjes().map((b) => b.nr)); return Array.from({ length: this.c.aantal_bakjes }, (_, i) => i + 1).filter((n) => !vol.has(n)); },
  _tekenKlaar() {
    const f = this.kf, vrij = this._vrijeBakjes(), tot = f.vr + f.ko, sc = this.$(".vs")?.scrollTop || 0;
    if (f.eigen) f.eigen = f.eigen.filter((n) => vrij.includes(n));
    const gekozen = f.eigen ? [...f.eigen].sort((a, b) => a - b) : vrij.slice(0, tot), klopt = gekozen.length === tot;
    const stap = (k, t) => `<div class="pers"><span>${t}</span><div class="stap"><button data-a="kfaantal" data-v="${k}-" aria-label="Minder" ${f[k] ? "" : "disabled"}>−</button><output>${f[k]}</output><button data-a="kfaantal" data-v="${k}+" aria-label="Meer" ${tot < vrij.length ? "" : "disabled"}>+</button></div></div>`;
    const waar = (l, plek) => (l.length ? `${PLEK[plek]} ${l.length === 1 ? "bakje" : "bakjes"} <b>${l.join(", ")}</b>` : "");
    this._vel(`${KOP("Klaar met koken")}<div class="vs"><p class="hint" style="font-size:16px">${schotel(f.naam)} ${esc(f.naam)}. Hoeveel porties heb je over?</p>${stap("vr", "❄️ Voor de vriezer")}${stap("ko", "🧊 Voor de koelkast")}
      ${tot ? `<div>${klopt ? `<p class="bakkeuze">Doe het in ${[waar(gekozen.slice(0, f.vr), "vriezer"), waar(gekozen.slice(f.vr), "koelkast")].filter(Boolean).join(" en ")}.</p>` : `<p class="bakkeuze">Kies ${tot} ${tot === 1 ? "bakje" : "bakjes"}, je hebt er ${gekozen.length}.</p>`}${f.eigen ? `<div class="nrs" style="margin-top:10px">${Array.from({ length: this.c.aantal_bakjes }, (_, i) => i + 1).map((n) => `<button data-a="kfnr" data-v="${n}" class="${gekozen.includes(n) ? "aan" : ""}" aria-pressed="${gekozen.includes(n)}" ${vrij.includes(n) ? "" : "disabled"}>${n}</button>`).join("")}</div>` : '<button class="klein" style="margin-top:8px" data-a="kfeigen">Andere bakjes kiezen</button>'}</div>` : vrij.length ? "" : '<p class="letop">Alle bakjes zijn vol.</p>'}
      ${f.uid ? `<div><p class="hint">Hoe vond je het?</p>${this._sters(f.sterren, "kfster")}</div>` : ""}</div>
      <button class="knop" style="flex:none" data-a="kfbewaar" ${klopt ? "" : "disabled"}>${tot ? "Opslaan" : "Niets over, klaar"}</button>`);
    this.$(".vs").scrollTop = sc;
  },
  _a_kfaantal(v) { const k = v.slice(0, 2), f = this.kf; f[k] = Math.max(0, f[k] + (v[2] === "+" ? 1 : -1)); if (!(f.vr + f.ko)) f.eigen = null; this._tekenKlaar(); },
  _a_kfeigen() { const f = this.kf; f.eigen = this._vrijeBakjes().slice(0, f.vr + f.ko); this._tekenKlaar(); },
  _a_kfnr(n) { const f = this.kf; f.eigen = f.eigen.includes(+n) ? f.eigen.filter((x) => x !== +n) : [...f.eigen, +n]; this._tekenKlaar(); },
  _a_kfster(n) { this.kf.sterren = +n; this._tekenKlaar(); },
  async _a_kfbewaar(_, knop) {
    const f = this.kf; knop.disabled = true;
    try {
      const r = await this._h.callService("boodschappen", "klaar_met_koken", { gerecht: f.naam, vriezer: f.vr, koelkast: f.ko, ...(f.eigen ? { nummers: [...f.eigen].sort((a, b) => a - b) } : {}) }, undefined, false, true);
      if (f.uid && f.sterren !== f.oud) await this._h.callWS({ type: "boodschappen/gerecht_info", uid: f.uid, sterren: f.sterren }).catch(() => {});
      this._sluit(); this._laadLaatst(); const l = (r?.response?.bakjes || []).map((b) => b.bakje);
      this._toast(l.length ? `${f.naam} staat in bakje ${l.join(", ")}` : "Eet smakelijk!");
    } catch (e) { knop.disabled = false; this._toast(e?.message || "Niet gelukt, probeer het nog eens"); }
  },

  /* ---------- recept van een link ---------- */
  _a_vanlink() {
    this._vel(`${KOP("Recept van een link")}<label>Link naar het recept<input class="lk" type="url" inputmode="url" placeholder="https://" autocomplete="off"></label><p class="hint">Werkt met veel receptensites, maar niet met allemaal. Albert Heijn, TikTok en Instagram laten het niet toe.</p><button class="knop" style="flex:none" data-a="lkhaal">Recept ophalen</button>`);
    const v = this.$(".lk"); v.focus(); v.addEventListener("keydown", (e) => e.key === "Enter" && this.$("[data-a=lkhaal]").click());
  },
  async _a_lkhaal(_, knop) {
    const veld = this.$(".lk"), l = veld.value.trim(); if (!l) return this._toast("Plak eerst een link");
    knop.disabled = true; knop.textContent = "Bezig met ophalen…";
    try {
      const r = await this._h.callWS({ type: "boodschappen/recept_van_link", link: l });
      if (this.$(".lk") !== veld) return; // intussen gesloten
      let naam = netjes(r.naam); for (let i = 2; this._gerecht(naam); i++) naam = `${netjes(r.naam).slice(0, 95)} ${i}`;
      this.g = { uid: null, naam, basis: r.personen || 4, ingr: r.ingredienten, stappen: r.bereiding, timers: [], info: { bron: link(r.bron)?.href } };
      this.nakijken = `Kijk het recept na voordat je het opslaat.${r.personen ? "" : " Het aantal personen stond er niet bij en staat nu op 4."}${r.bereiding.length ? "" : " De bereiding stond er niet bij."}`;
      this._a_bewerk();
    } catch (e) { knop.disabled = false; knop.textContent = "Recept ophalen"; this._toast(e?.message || "Ophalen niet gelukt"); }
  },
  _a_bewerk() { basis.bewerk.call(this); if (this.nakijken) { this.$(".vs").insertAdjacentHTML("afterbegin", `<p class="letop">${esc(this.nakijken)}</p>`); this.nakijken = null; } },

  /* ---------- terugkerende boodschappen ---------- */
  _tekenLijst() {
    basis.tekenLijst.call(this);
    const b = this.$(".routeknop"); if (b) { b.classList.remove("routeknop"); b.insertAdjacentHTML("beforebegin", '<div class="onder"><button class="klein" data-a="herhaal">🔁 Terugkerende boodschappen</button></div>'); b.previousElementSibling.append(b); }
  },
  _a_herhaal() { this.hf = { naam: "", om: "1w", datum: iso(vandaag()), oud: null }; this._tekenHerhaal(); },
  _tekenHerhaal(regels) {
    const f = this.hf, l = (regels || this._regels("Terugkerend")).map(leesHerhaal).filter(Boolean).sort((a, b) => (a.datum < b.datum ? -1 : 1)); this.hl = l;
    this._vel(`${KOP("Terugkerende boodschappen")}<div class="vs"><p class="hint">Deze producten komen vanzelf op je lijst. Staat iets er nog op, dan komt het er niet dubbel bij.</p>
      <div class="hlijst">${l.map((x, i) => `<div class="hrij"><span class="em" aria-hidden="true">${herken(ontleed(x.naam).naam).e}</span><span class="nm">${esc(hoofd(x.naam))}<small>${HTEKST[x.om] || `Om de ${parseInt(x.om)} ${{ d: "dagen", w: "weken", m: "maanden" }[x.om.slice(-1)]}`}, weer op ${vanIso(x.datum).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" })}</small></span><button data-a="hwijzig" data-v="${i}" aria-label="${esc(x.naam)} wijzigen"><ha-icon icon="mdi:pencil"></ha-icon></button><button data-a="hweg" data-v="${i}" aria-label="${esc(x.naam)} verwijderen"><ha-icon icon="mdi:close"></ha-icon></button></div>`).join("")}</div>
      <h4>${f.oud ? "Wijzigen" : "Toevoegen"}</h4><label>Product, eventueel met hoeveelheid<input class="hn" maxlength="100" value="${esc(f.naam)}" placeholder="Bijv. 2 l melk" autocomplete="off"></label><div class="isug hsug"></div>
      <div class="keuze">${HERHAAL.map(([v, t]) => `<button class="chip ${v === f.om ? "aan" : ""}" data-a="hom" data-v="${v}" aria-pressed="${v === f.om}">${t}</button>`).join("")}</div>
      <label>${f.oud ? "Volgende keer" : "Eerste keer"}<input class="hd" type="date" value="${f.datum}"></label></div><button class="knop" style="flex:none" data-a="hbewaar">${f.oud ? "Opslaan" : "Toevoegen"}</button>`);
    this.$(".hn").addEventListener("input", () => this._hHulp()); this.$(".hsug").addEventListener("pointerdown", (e) => e.preventDefault()); this._hHulp();
  },
  _hHulp() {
    const n = ontleed(this.$(".hn").value).naam, l = n.length > 1 ? Card.zoek(n, 12) : [];
    this.$(".hsug").innerHTML = l.map((w) => `<button class="chip ${zelfde(w, n) ? "aan" : ""}" data-a="hkies" data-v="${esc(w)}">${herken(w).e} ${esc(w)}</button>`).join(""); this.$(".hsug").style.display = l.length ? "" : "none";
  },
  _leesHf() { this.hf.naam = this.$(".hn").value; this.hf.datum = this.$(".hd").value; },
  _a_hkies(w) { const v = this.$(".hn"), n = ontleed(v.value).naam; v.value = v.value.trimEnd().slice(0, v.value.trimEnd().length - n.length) + w; this._hHulp(); },
  _a_hom(v) { this._leesHf(); this.hf.om = v; const y = this.$(".vs").scrollTop; this._tekenHerhaal(); this.$(".vs").scrollTop = y; },
  _a_hwijzig(i) { const x = this.hl[+i]; this.hf = { naam: x.naam, om: x.om, datum: x.datum, oud: x.regel }; this._tekenHerhaal(); this.$(".vs").scrollTop = 1e6; },
  async _hSchrijf(fn, klaar) {
    if (this._bezig) return; this._bezig = true;
    try {
      let nieuw; await this._schrijf("Terugkerend", (l) => (nieuw = fn(l)));
      const erbij = await this._h.callWS({ type: "boodschappen/herhaal_nu" });
      const { items } = await this._h.callWS({ type: "todo/item/list", entity_id: this.c.instellingen });
      this.hf = { naam: "", om: "1w", datum: iso(vandaag()), oud: null }; if (this.$(".hn")) this._tekenHerhaal(this._regels("Terugkerend", items));
      this._toast(erbij.length ? `${hoofd(erbij.join(", "))} staat nu op je lijst` : klaar);
    } catch (e) { this._toast("Opslaan niet gelukt: " + (e?.message || "geen verbinding")); }
    this._bezig = false;
  },
  _a_hweg(i) { const x = this.hl[+i]; this._hSchrijf((l) => l.filter((r) => r !== x.regel), `${hoofd(x.naam)} komt niet meer vanzelf op je lijst`); },
  _a_hbewaar() {
    this._leesHf(); const f = this.hf, naam = netjes(f.naam);
    if (!naam) return this._toast("Vul een product in"); if (!/^\d{4}-\d{2}-\d{2}$/.test(f.datum)) return this._toast("Kies een datum");
    const regel = `${naam}: ${f.om}${f.om.endsWith("m") ? +f.datum.slice(8) : ""} ${f.datum}`, zelf = (r) => { const x = leesHerhaal(r); return x && zelfde(ontleed(x.naam).naam, ontleed(naam).naam); };
    if (this.hl.some((x) => x.regel !== f.oud && zelf(x.regel))) return this._toast(`${hoofd(ontleed(naam).naam)} staat er al tussen`);
    this._hSchrijf((l) => [...l.filter((r) => r !== f.oud), regel], `${hoofd(naam)} komt voortaan vanzelf op je lijst`);
  },

  /* ---------- reservekopie (alleen voor beheerders) ---------- */
  async _a_kopie() {
    this._vel(`${KOP("Reservekopie")}<div class="vs"><p class="hint">Bevat je gerechten, bakjes, weekmenu en instellingen. In een gedownload bestand zitten ook je foto's.</p><div class="ingr klijst"><p class="leeg">Laden…</p></div></div>
      <div class="knoppen"><button class="knop licht" data-a="kpnieuw">Nu maken</button><button class="knop" data-a="kpdown">Downloaden</button></div><button class="knop licht" style="flex:none" data-a="kpbestand">Bestand terugzetten</button>`);
    this._kopieen(() => this._h.callWS({ type: "boodschappen/kopieen" }));
  },
  async _kopieen(fn, klaar) {
    try {
      const l = await fn(), b = this.$(".klijst"); if (!b) return;
      b.innerHTML = l.length ? l.map((k) => `<div class="krij"><span class="nm">${hoofd(new Date(k.gemaakt).toLocaleString("nl-NL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}<small class="bij-g">${k.gerechten} ${k.gerechten === 1 ? "gerecht" : "gerechten"}</small></span><button class="klein" data-a="kpkies" data-v="${esc(k.naam)}">Terugzetten</button></div>`).join("") : '<p class="leeg">Er zijn nog geen kopieën.</p>';
      if (klaar) this._toast(klaar);
    } catch (e) { this._toast(e?.message || "Niet gelukt"); }
  },
  _a_kpnieuw() { this._kopieen(() => this._h.callWS({ type: "boodschappen/kopie_maken" }), "De reservekopie is bijgewerkt"); },
  async _a_kpdown() {
    try {
      const { path } = await this._h.callWS({ type: "auth/sign_path", path: "/api/boodschappen/kopie" }), a = document.createElement("a");
      a.href = path; a.download = ""; a.style.display = "none"; document.body.append(a); a.click(); a.remove();
    } catch (e) { this._toast("Downloaden niet gelukt"); }
  },
  _a_kpkies(naam) { this._vraagTerug((wijze) => this._h.callWS({ type: "boodschappen/kopie_terug", naam, wijze })); },
  _a_kpbestand() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".zip,.json,application/zip,application/json";
    i.onchange = () => i.files[0] && this._vraagTerug(async (wijze) => {
      const r = await this._h.fetchWithAuth(`/api/boodschappen/kopie?wijze=${wijze}`, { method: "POST", body: i.files[0] }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || "dit bestand kan niet worden gelezen"); return j;
    });
    i.click();
  },
  _vraagTerug(fn) {
    this.terug = fn;
    this._vel(`${KOP("Wat wil je terugzetten?")}<button class="knop" style="flex:none" data-a="kpja" data-v="aanvullen">Alleen gerechten die ik mis</button><p class="hint">Alles wat je nu hebt, blijft staan.</p>
      <button class="knop rood" style="flex:none" data-a="kpja" data-v="alles">Alles vervangen</button><p class="hint">Gerechten, bakjes, weekmenu en instellingen worden vervangen door de kopie. Je boodschappenlijst blijft staan. Van hoe het nu is, wordt eerst een kopie gemaakt.</p>`);
  },
  async _a_kpja(wijze) {
    this.shadowRoot.querySelectorAll("[data-a=kpja]").forEach((b) => (b.disabled = true));
    try { const r = await this.terug(wijze); this._sluit(); this._laadLaatst(); this._laadPlan(); this._toast(wijze === "alles" ? `Teruggezet, met ${r.gerechten} gerechten` : r.gerechten ? `${r.gerechten} ${r.gerechten === 1 ? "gerecht" : "gerechten"} toegevoegd` : "Je had alle gerechten al"); }
    catch (e) { this._sluit(); this._toast("Terugzetten niet gelukt: " + (e?.message || "geen verbinding")); }
  },
});
};
window.dispatchEvent(new Event("boodschappen-deel3"));
