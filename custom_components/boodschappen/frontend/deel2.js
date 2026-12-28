/* Boodschappen-kaart deel 2: favorieten, looproute, vaste voorraad en weekplanning */
window.BOODSCHAPPEN_DEEL2 = (Card, H) => {
const { esc, hoofd, netjes, ontleed, hoeveel, zelfde, herken, schotel, vaakGekocht, PLEK, vandaag, iso, kort, plat, afd, alles } = H;
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const maandag = (d) => plus(d, -((d.getDay() + 6) % 7));
const vanIso = (s) => { const [j, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(j, m - 1, d); };
const KOP = (t, extra = "") => `<div class="kop"><span>${t}</span>${extra}<button data-a="sluit" aria-label="Sluiten"><ha-icon icon="mdi:close"></ha-icon></button></div>`;

Card.extraCss = `
.routeknop{display:block;margin:22px auto 0}
.uitleg{margin:4px 4px 12px;font-size:15px;line-height:1.45;color:var(--secondary-text-color)}
.kies .klein{margin:14px 0 0}
.afds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.afds button{display:flex;align-items:center;gap:8px;min-height:50px;border-radius:14px;padding:6px 10px;text-align:left;font-size:15px;line-height:1.2;background:var(--primary-background-color)}
.afds b{flex:none;min-width:26px;height:26px;border-radius:13px;display:grid;place-items:center;background:var(--rand);font-size:14px}
.afds .aan b{background:var(--accent);color:var(--text-primary-color,#fff)}
.weg{display:flex;flex-wrap:wrap;gap:8px}.weg .chip{background:var(--primary-background-color)}
.invoer{display:flex;gap:8px}.invoer input{flex:1;min-width:0}.invoer .knop{flex:none;height:50px}
.weekkop{display:flex;align-items:center;gap:6px;margin-bottom:12px}
.weekkop b{flex:1;text-align:center;font-weight:500;font-size:18px}
.weekkop button{width:48px;height:48px;border-radius:24px;background:var(--card-background-color);flex:none}
.weekkop .nu{width:auto;padding:0 16px}
.dagen{display:grid;gap:8px}
.dag{display:grid;grid-template-columns:58px 1fr 48px;gap:8px;align-items:center;border-radius:16px;background:var(--card-background-color);padding:8px;border:2px solid transparent;min-height:72px}
.dag.vandaag{border-color:var(--accent)}.dag.voorbij{opacity:.6}
.dag .dl{text-align:center;font-size:14px;line-height:1.3;color:var(--secondary-text-color)}
.dag .dl b{display:block;font-size:22px;font-weight:500;color:var(--primary-text-color)}
.dag .evs{display:grid;gap:6px;min-width:0}
.dag .bij{width:48px;height:48px;border-radius:24px;color:var(--secondary-text-color)}
.ev{display:flex;gap:10px;align-items:center;width:100%;text-align:left;padding:8px 10px;border-radius:12px;background:var(--primary-background-color);font-size:16px;line-height:1.25;overflow-wrap:anywhere;hyphens:auto}
.ev .em{font-size:26px;width:30px}
.ev small{display:block;font-size:13px;color:var(--secondary-text-color);margin-top:3px}
.ev .heb{color:var(--success-color,#43a047)}
.wide .dagen{grid-template-columns:repeat(7,1fr)}
.wide .dag{grid-template-columns:1fr;grid-template-rows:auto 1fr auto;align-items:start;min-height:320px}
.wide .ev{flex-direction:column;align-items:flex-start;gap:4px;font-size:15px}
.wide .dag .bij{justify-self:center}
.weekknop{margin-top:14px;width:100%}.wide .weekknop{max-width:420px;display:block;margin-left:auto;margin-right:auto}
.hulp{display:grid;gap:8px}.hulp:empty{display:none}
.isug{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;min-height:44px;align-items:center}.isug::-webkit-scrollbar{display:none}
.isug .chip,.mis .chip{background:var(--primary-background-color);color:var(--primary-text-color);font-size:15px}
.isug .chip.aan{background:var(--accent);color:var(--text-primary-color,#fff)}
.mis{border:1px solid var(--rand);border-radius:12px;padding:10px 12px;display:grid;gap:8px;font-size:15px}
.mis div{display:flex;flex-wrap:wrap;gap:8px}
.bij-g{display:block;font-size:12px;color:var(--secondary-text-color)}
.pextra{display:grid;gap:14px}.pextra:empty{display:none}
.kopje{margin:0 0 6px;font-size:14px;color:var(--secondary-text-color)}
`;

Object.assign(Card.prototype, {
  /* ---------- gedeelde instellingen (verborgen takenlijst) ---------- */
  _regels(naam, bron) { const i = (bron || this.inst || []).find((x) => x.summary === naam); return (i?.description || "").split("\n").map((r) => r.trim()).filter(Boolean); },
  async _schrijf(naam, fn) {
    const entity_id = this.c.instellingen, { items } = await this._h.callWS({ type: "todo/item/list", entity_id });
    const i = items.find((x) => x.summary === naam), description = fn(this._regels(naam, items)).join("\n");
    await this._h.callService("todo", i ? "update_item" : "add_item", { item: i ? i.uid : naam, description }, { entity_id });
  },

  /* ---------- favorieten ---------- */
  async _telAankopen(namen) {
    const dag = iso(vandaag()).slice(2).replace(/-/g, "");
    await this._schrijf("Aankopen", (regels) => {
      const l = regels.map((r) => { const k = r.lastIndexOf(":"); return { n: r.slice(0, k), d: r.slice(k + 1).trim().split(" ") }; }).filter((x) => x.n);
      namen.map((n) => n.toLowerCase().trim()).filter(Boolean).forEach((n) => {
        const x = l.find((y) => zelfde(y.n, n));
        if (!x) l.push({ n, d: [dag] }); else if (!x.d.includes(dag)) x.d = [dag, ...x.d].slice(0, 8);
      });
      return l.sort((a, b) => (a.d[0] < b.d[0] ? 1 : -1)).slice(0, 300).map((x) => `${x.n}: ${x.d.join(" ")}`);
    });
  },
  _vaak() { return vaakGekocht(this._regels("Aankopen")); },
  _kiesFavorieten(tegels) {
    const v = this._vaak(), rest = this.c.favorieten.filter((f) => !v.some((x) => zelfde(x, f)));
    return v.length ? `<h3><span>Koop je vaak</span></h3>${tegels(v)}<h3><span>Andere basisproducten</span></h3>${tegels(rest)}`
      : `<p class="uitleg">Wat je op twee of meer dagen koopt, komt hier vanzelf vooraan te staan.</p>${tegels(rest)}`;
  },

  /* ---------- vaste voorraad ---------- */
  _inHuis(ingr) { const v = this._regels("Vaste voorraad"); return new Set(ingr.map((t, i) => (v.some((x) => zelfde(x, ontleed(t).naam)) ? i : -1)).filter((i) => i >= 0)); },
  _kiesVoorraad(tegels) {
    const v = this._regels("Vaste voorraad");
    return `<p class="uitleg">Dit heb je normaal altijd in huis en wordt bij gerechten overgeslagen. Is er iets op? Tik het aan, dan komt het op je lijst.</p>${tegels(v)}<button class="klein" data-a="vvopen">Voorraad aanpassen</button>`;
  },
  _a_vvopen() {
    this._vel(`${KOP("Vaste voorraad")}<div class="vs"><form class="invoer"><input class="vvn" placeholder="Bijv. sojasaus" aria-label="Product" autocomplete="off"><button class="knop">Toevoegen</button></form><div class="isug"></div><p class="hint">Tik hieronder op een product om het te verwijderen.</p><div class="weg"></div></div>`);
    this.$(".invoer").addEventListener("submit", (e) => {
      e.preventDefault(); const n = netjes(this.$(".vvn").value); if (n) this._a_vvkies(n);
    });
    this.$(".vvn").addEventListener("input", () => this._vvHulp());
    this.$(".isug").addEventListener("pointerdown", (e) => e.preventDefault()); // toetsenbord open houden
    this._tekenVv(this._regels("Vaste voorraad"));
  },
  _a_vvkies(n) {
    this.$(".vvn").value = ""; this._vv((l) => (l.some((x) => zelfde(x, n)) ? l : [...l, n])); this._vvHulp();
  },
  _vvHulp() { // suggesties uit de productenlijst, zonder wat er al in de voorraad staat
    const b = this.$(".isug"), n = netjes(this.$(".vvn").value), al = this._vvl || [];
    const heb = al.some((x) => zelfde(x, n)), l = heb ? [] : zoek(n, 20).filter((w) => !al.some((x) => zelfde(x, w))).slice(0, 12);
    b.innerHTML = l.length ? l.map((w) => chip("vvkies", w, w, plat(w) === plat(n))).join("")
      : `<span class="hint">${heb ? "Staat al in je voorraad" : n.length > 1 ? "Geen suggestie, je mag het gewoon zo toevoegen" : "Typ een product en tik een suggestie aan"}</span>`;
    b.scrollLeft = 0;
  },
  _tekenVv(l) { this._vvl = l; if (this.$(".vvn")) this._vvHulp(); const w = this.$(".weg"); if (w) w.innerHTML = [...l].sort((a, b) => a.localeCompare(b, "nl")).map((x) => `<button class="chip" data-a="vvweg" data-v="${esc(x)}" aria-label="${esc(x)} verwijderen">${herken(x).e} ${esc(hoofd(x))} ✕</button>`).join(""); },
  async _vv(fn) { try { await this._schrijf("Vaste voorraad", (l) => { const n = fn(l); this._tekenVv(n); return n; }); } catch (e) { this._toast("Opslaan niet gelukt"); } },
  _a_vvweg(x) { this._vv((l) => l.filter((y) => y !== x)); },

  /* ---------- looproute ---------- */
  _volgorde() {
    const A = afd(), r = this._regels("Looproute").map((n) => A.findIndex((a) => a.n === n)).filter((i) => i >= 0);
    return [A.length, ...new Set([...r, ...A.keys()])]; // producten zonder afdeling bovenaan
  },
  _a_route() { this.rt = this._regels("Looproute").filter((n) => afd().some((a) => a.n === n)); this._tekenRoute(); },
  _tekenRoute() {
    const sc = this.$(".vs")?.scrollTop || 0;
    this._vel(`${KOP("Looproute door je winkel")}<div class="vs"><p class="hint">Tik de afdelingen aan in de volgorde waarin je er langsloopt. Je lijst volgt dan die route. Afdelingen die je overslaat, komen achteraan.</p>
      <div class="afds">${afd().map((a) => { const n = this.rt.indexOf(a.n) + 1; return `<button data-a="rtik" data-v="${esc(a.n)}" class="${n ? "aan" : ""}" aria-pressed="${!!n}"><b>${n || ""}</b><span>${a.e} ${esc(a.n)}</span></button>`; }).join("")}</div></div>
      <div class="knoppen"><button class="knop licht" data-a="rwis">Opnieuw</button><button class="knop" data-a="rbewaar">Opslaan</button></div>`, true);
    this.$(".vs").scrollTop = sc;
  },
  _a_rtik(n) { this.rt = this.rt.includes(n) ? this.rt.filter((x) => x !== n) : [...this.rt, n]; this._tekenRoute(); },
  _a_rwis() { this.rt = []; this._tekenRoute(); },
  async _a_rbewaar() { try { await this._schrijf("Looproute", () => this.rt); this._sluit(); this._toast("Looproute opgeslagen"); } catch (e) { this._toast("Opslaan niet gelukt"); } },

  /* ---------- weekplanning (kalender Weekmenu) ---------- */
  _planTik() { if (this.tab === "planning" && !this.$(".laag") && Date.now() - (this._planTijd || 0) > 30000) this._laadPlan(); },
  async _laadPlan() {
    if (!this.c.kalender) return;
    this.wk ||= maandag(vandaag()); this._planTijd = Date.now();
    const nu = vandaag(), van = this.wk < nu ? this.wk : nu, tot = plus(this.wk, 7), beurt = (this._beurt = (this._beurt || 0) + 1);
    try {
      const l = await this._h.callApi("GET", `calendars/${this.c.kalender}?start=${encodeURIComponent(van.toISOString())}&end=${encodeURIComponent((tot > nu ? tot : plus(nu, 1)).toISOString())}`);
      if (beurt !== this._beurt) return;
      this.ev = l.map((e) => {
        const d = e.description || "", s = e.start.date || iso(new Date(e.start.dateTime));
        return { uid: e.uid, rec: e.recurrence_id || undefined, naam: e.summary || "", dag: s, vers: /^vers koken$/im.test(d), pers: +(d.match(/^personen: *(\d+)/im) || [])[1] || null, opl: /^op boodschappenlijst$/im.test(d) };
      }).sort((a, b) => (a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : 0));
    } catch (e) { this._toast("Planning laden niet gelukt"); if (!this.ev) this.ev = []; }
    this._tekenPlan();
  },
  _gerecht(naam) { return (this.ger || []).find((g) => g.summary.toLowerCase().trim() === naam.toLowerCase().trim()); },
  _verdeel() { // elk gevuld bakje telt maar één keer mee, het eerst op te eten bakje eerst
    const vrij = this._bakjes().sort((a, b) => a.rest - b.rest), nu = iso(vandaag());
    (this.ev || []).forEach((e) => {
      e.bak = null; e.recept = this._gerecht(e.naam);
      if (e.dag < nu || e.vers) return;
      const k = vrij.findIndex((b) => b.naam.toLowerCase().trim() === e.naam.toLowerCase().trim());
      if (k >= 0) { e.bak = vrij.splice(k, 1)[0]; }
    });
  },
  _status(e) {
    if (e.dag < iso(vandaag())) return "";
    if (e.bak) return `<small class="heb">${PLEK[e.bak.plek]} Bakje ${e.bak.nr} in de ${e.bak.plek}</small>`;
    if (e.recept) return `<small>🍳 Koken voor ${e.pers || this._pers(this._lees(e.recept))}${e.opl ? "<br>✓ Boodschappen op de lijst" : ""}</small>`;
    return "<small>Niet in een bakje</small>";
  },
  _tekenPlan() {
    if (!this.ev || this.tab !== "planning") return;
    this._verdeel();
    const nu = iso(vandaag()), dezeWk = iso(this.wk) === iso(maandag(vandaag()));
    this.$(".plan").innerHTML = `<div class="weekkop"><button data-a="pweek" data-v="-7" aria-label="Vorige week"><ha-icon icon="mdi:chevron-left"></ha-icon></button><b>${dezeWk ? "Deze week" : `${kort(this.wk)} – ${kort(plus(this.wk, 6))}`}</b>${dezeWk ? "" : '<button class="nu" data-a="pweek" data-v="0">Vandaag</button>'}<button data-a="pweek" data-v="7" aria-label="Volgende week"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div>
      <div class="dagen">${[0, 1, 2, 3, 4, 5, 6].map((n) => {
        const d = plus(this.wk, n), s = iso(d);
        return `<div class="dag ${s === nu ? "vandaag" : s < nu ? "voorbij" : ""}"><div class="dl">${hoofd(d.toLocaleDateString("nl-NL", { weekday: "short" }))}<b>${d.getDate()}</b></div><div class="evs">${this.ev.map((e, i) => (e.dag === s ? `<button class="ev" data-a="popen" data-v="${i}"><span class="em" aria-hidden="true">${schotel(e.naam)}</span><span>${esc(e.naam)}${this._status(e)}</span></button>` : "")).join("")}</div><button class="bij" data-a="pnieuw" data-v="${s}" aria-label="Eten plannen op ${d.toLocaleDateString("nl-NL", { weekday: "long" })}"><ha-icon icon="mdi:plus"></ha-icon></button></div>`;
      }).join("")}</div><button class="knop weekknop" data-a="pwinkel">🛒 Boodschappen voor deze week</button>`;
  },
  _a_pweek(n) { this.wk = +n ? plus(this.wk, +n) : maandag(vandaag()); this._laadPlan(); },
  _a_popen(i) {
    const e = this.ev[+i]; if (!e) return; this.pe = e;
    this._vel(`${KOP(`${schotel(e.naam)} ${esc(e.naam)}`, '<button data-a="pwijzig" aria-label="Wijzigen"><ha-icon icon="mdi:pencil"></ha-icon></button>')}
      <p class="hint" style="font-size:16px">${hoofd(vanIso(e.dag).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" }))}</p>
      ${e.bak ? `<p class="letop" style="border-color:var(--success-color,#43a047)">Dit heb je nog: bakje ${e.bak.nr} in de ${e.bak.plek}.</p>` : ""}
      ${e.recept ? '<button class="knop licht" style="flex:none" data-a="precept">Recept openen</button>' : ""}
      ${e.bak ? `<button class="knop" style="flex:none" data-a="popgegeten">Bakje ${e.bak.nr} is opgegeten</button>` : ""}
      <button class="knop rood" style="flex:none" data-a="pweg">Uit planning halen</button>`);
  },
  _a_precept() { const e = this.pe; this._a_open(e.recept.uid); if (e.pers) this.g.pers = e.pers; this.g.tab = "koken"; this._tekenGerecht(); },
  _a_popgegeten() { const b = this.pe.bak; this._bak((d) => d("remove_item", { item: [b.uid] }), `Bakje ${b.nr} is weer vrij`); },
  async _plan(fn, klaar) {
    if (this._bezig) return; this._bezig = true;
    try { await fn(); this._sluit(); this._toast(klaar); await this._laadPlan(); } catch (e) { this._toast("Niet gelukt: " + (e?.message || "geen verbinding")); }
    this._bezig = false;
  },
  _bewaarEv(e) {
    const event = { summary: e.naam, dtstart: e.dag, dtend: iso(plus(vanIso(e.dag), 1)), description: [e.pers && `Personen: ${e.pers}`, e.vers && "Vers koken", e.opl && "Op boodschappenlijst"].filter(Boolean).join("\n") };
    return this._h.callWS({ type: `calendar/event/${e.uid ? "update" : "create"}`, entity_id: this.c.kalender, ...(e.uid ? { uid: e.uid } : {}), ...(e.rec ? { recurrence_id: e.rec } : {}), event });
  },
  _a_pweg() { const e = this.pe; this._plan(() => this._h.callWS({ type: "calendar/event/delete", entity_id: this.c.kalender, uid: e.uid, ...(e.rec ? { recurrence_id: e.rec } : {}) }), `${e.naam} is uit de planning gehaald`); },
  _a_pnieuw(dag) { this.pf = { dag, naam: "", pers: null, vers: false }; this._tekenPlanForm(); },
  _a_pwijzig() { const e = this.pe; this.pf = { uid: e.uid, rec: e.rec, dag: e.dag, naam: e.naam, pers: e.pers, vers: e.vers, opl: e.opl, oud: `${e.naam}|${e.pers}` }; this._tekenPlanForm(); },
  _tekenPlanForm() {
    const f = this.pf;
    this._vel(`${KOP(f.uid ? "Planning wijzigen" : "Wat ga je eten?")}<div class="vs"><label>Kies hieronder of typ zelf iets<input class="pn" value="${esc(f.naam)}" placeholder="Bijv. Uit eten" maxlength="100" autocomplete="off"></label><div class="pkeuze"></div><div class="pextra"></div>
      <label>Dag<input class="pd" type="date" value="${f.dag}"></label></div><button class="knop" style="flex:none" data-a="pbewaar">Opslaan</button>`);
    this.$(".pn").addEventListener("input", () => { this.pf.pers = null; this.pf.vers = false; this._tekenPlanKeuze(); });
    this._tekenPlanKeuze();
  },
  _tekenPlanKeuze() {
    const f = this.pf, q = this.$(".pn").value.trim().toLowerCase(), bak = new Map();
    this._bakjes().sort((a, b) => a.rest - b.rest).forEach((b) => { const k = b.naam.toLowerCase().trim(); bak.set(k, { naam: b.naam, l: [...(bak.get(k)?.l || []), b] }); });
    const ger = [...(this.ger || [])].map((g) => g.summary).sort((a, b) => a.localeCompare(b, "nl")), exact = bak.has(q) || ger.some((g) => g.toLowerCase().trim() === q);
    const past = (n) => !q || exact || n.toLowerCase().includes(q), chip = (n, t, e) => `<button class="chip ${n.toLowerCase().trim() === q ? "aan" : ""}" data-a="pkies" data-v="${esc(n)}">${e} ${esc(n)}${t}</button>`;
    const a = [...bak.values()].filter((x) => past(x.naam)).map((x) => chip(x.naam, x.l.length > 1 ? ` (${x.l.length}×)` : "", PLEK[x.l[0].plek])).join(""), b = ger.filter(past).map((n) => chip(n, "", schotel(n))).join("");
    this.$(".pkeuze").innerHTML = (a ? `<p class="kopje">Heb je nog in een bakje</p><div class="keuze" style="margin-bottom:12px">${a}</div>` : "") + (b ? `<p class="kopje">Je gerechten</p><div class="keuze">${b}</div>` : "");
    const g = this._gerecht(q), heb = bak.has(q);
    if (g && !f.pers) f.pers = this._pers(this._lees(g));
    this.$(".pextra").innerHTML = (heb && g ? `<div class="seg"><button data-a="pvers" data-v="" class="${f.vers ? "" : "aan"}">Uit een bakje</button><button data-a="pvers" data-v="1" class="${f.vers ? "aan" : ""}">Vers koken</button></div>` : "")
      + (g && (!heb || f.vers) ? `<div class="pers"><span>Koken voor</span><div class="stap"><button data-a="ppers" data-v="-1" aria-label="Minder personen">−</button><output>${f.pers}</output><button data-a="ppers" data-v="1" aria-label="Meer personen">+</button></div></div>` : "");
  },
  _a_pkies(n) { this.$(".pn").value = n; this.pf.pers = null; this.pf.vers = false; this._tekenPlanKeuze(); },
  _a_pvers(v) { this.pf.vers = !!v; this._tekenPlanKeuze(); },
  _a_ppers(d) { this.pf.pers = Math.min(50, Math.max(1, this.pf.pers + +d)); this._tekenPlanKeuze(); },
  _a_pbewaar() {
    const f = this.pf, naam = netjes(this.$(".pn").value), dag = this.$(".pd").value;
    if (!naam) return this._toast("Kies of typ wat je gaat eten");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dag)) return this._toast("Kies een dag");
    const pers = this._gerecht(naam) ? f.pers : null, opl = f.opl && f.oud === `${naam}|${pers}`;
    this._plan(() => this._bewaarEv({ ...f, naam, dag, pers, opl }), `${naam} staat in de planning`);
  },
  _a_pwinkel() {
    const nu = iso(vandaag()), van = iso(this.wk), tot = iso(plus(this.wk, 7)); this._verdeel();
    const l = this.ev.filter((e) => e.dag >= nu && e.dag >= van && e.dag < tot && e.recept && !e.bak && !e.opl);
    if (!l.length) return this._toast("Voor deze week hoeft er niets bij op de lijst");
    this.pw = l.map((e) => ({ e, aan: true })); this._tekenWinkel();
  },
  _tekenWinkel() {
    const n = this.pw.filter((x) => x.aan).length;
    this._vel(`${KOP("Boodschappen voor deze week")}<p class="hint">Gerechten uit een bakje worden overgeslagen. Hierna zie je alle producten bij elkaar.</p><div class="ingr">${this.pw.map((x, i) => `<div class="rij ${x.aan ? "" : "uit"}"><button class="vink" data-a="pwtik" data-v="${i}" role="checkbox" aria-checked="${x.aan}"><span class="bol ${x.aan ? "aan" : ""}">${x.aan ? '<ha-icon icon="mdi:check"></ha-icon>' : ""}</span><span class="nm">${esc(x.e.naam)}</span><span class="hv" style="padding-right:10px">${vanIso(x.e.dag).toLocaleDateString("nl-NL", { weekday: "short" })}, ${x.e.pers || this._pers(this._lees(x.e.recept))} pers.</span></button></div>`).join("")}</div>
      <button class="knop" style="flex:none" data-a="pwverder" ${n ? "" : "disabled"}>Verder</button>`);
  },
  _a_pwtik(i) { this.pw[+i].aan = !this.pw[+i].aan; this._tekenWinkel(); },
  /* alles bij elkaar opgeteld, zodat je in één keer kunt nalopen wat je al hebt */
  _a_pwverder() {
    const l = [];
    this.pw.filter((x) => x.aan).forEach(({ e }) => {
      const r = this._lees(e.recept), factor = (e.pers || this._pers(r)) / r.basis;
      r.ingr.forEach((t) => {
        const p = ontleed(t); let x = l.find((y) => zelfde(y.naam, p.naam));
        if (!x) l.push((x = { naam: p.naam, hv: {}, bij: new Set() }));
        x.bij.add(e.naam); if (p.n != null) x.hv[p.e] = (x.hv[p.e] || 0) + p.n * factor;
      });
    });
    const vast = this._inHuis(l.map((x) => x.naam));
    this.po = l.map((x, i) => ({ ...x, afd: herken(x.naam).a, aan: !vast.has(i) })); const v = this._volgorde();
    this.po.sort((a, b) => v.indexOf(a.afd) - v.indexOf(b.afd)); this._tekenOverzicht();
  },
  _tekenOverzicht() {
    const n = this.po.filter((x) => x.aan).length, sc = this.$(".ingr")?.scrollTop || 0;
    this._vel(`${KOP("Wat heb je al in huis?")}<p class="hint">Alles voor deze week bij elkaar opgeteld. Tik uit wat je nog hebt.${this.po.length > n ? " Je vaste voorraad staat al uit." : ""}</p><div class="ingr">${this.po.map((x, i) => `<div class="rij ${x.aan ? "" : "uit"}"><button class="vink" data-a="potik" data-v="${i}" role="checkbox" aria-checked="${x.aan}"><span class="bol ${x.aan ? "aan" : ""}">${x.aan ? '<ha-icon icon="mdi:check"></ha-icon>' : ""}</span><span class="em" aria-hidden="true">${herken(x.naam).e}</span><span class="nm">${esc(hoofd(x.naam))}<small class="bij-g">${esc([...x.bij].join(", "))}</small></span><span class="hv" style="padding-right:10px">${Object.entries(x.hv).map(([e, v]) => hoeveel(v, e)).join(" + ")}</span></button></div>`).join("")}</div>
      <div class="knoppen"><button class="knop licht" style="flex:0 1 auto" data-a="pwterug">Terug</button><button class="knop" data-a="pwja">${n ? `Zet ${n} ${n === 1 ? "product" : "producten"} op de lijst` : "Klaar, alles in huis"}</button></div>`);
    this.$(".ingr").scrollTop = sc;
  },
  _a_potik(i) { this.po[+i].aan = !this.po[+i].aan; this._tekenOverzicht(); },
  _a_pwterug() { this._tekenWinkel(); },
  _a_pwja(_, knop) {
    knop.disabled = true; const l = this.pw.filter((x) => x.aan).map((x) => x.e), overslaan = this.po.filter((x) => !x.aan).map((x) => x.naam);
    this._plan(async () => {
      for (const e of l) {
        await this._h.callService("boodschappen", "gerecht_op_lijst", { gerecht: e.recept.summary, personen: e.pers || this._pers(this._lees(e.recept)), overslaan, voorraad_meenemen: true, dag: e.dag }, undefined, true, true);
        e.opl = true; this.pw = this.pw.filter((x) => x.e !== e);
      }
    }, "De boodschappen staan op je lijst").finally(() => (knop.disabled = false));
  },
});

/* ---------- autofill bij ingrediënten ---------- */
const afstand = (a, b) => { // aantal typefouten, tot en met 2
  if (Math.abs(a.length - b.length) > 2) return 9;
  let r = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; }
  return r[b.length];
};
const zoek = (naam, max) => {
  const q = naam.toLowerCase().trim(), p = plat(q), los = q.split(/\s+/).filter((w) => w.length >= 4);
  if (p.length < 2) return [];
  return alles().map((w) => {
    const W = plat(w);
    const s = W === p ? 0 : W.startsWith(p) ? 1 : w.split(" ").some((x) => x.startsWith(q)) ? 2 : p.length >= 3 && W.includes(p) ? 3
      : W.length >= 4 && p.includes(W) ? 4 - W.length / 100 : p.length >= 5 && afstand(p, W) <= (p.length < 8 ? 1 : 2) ? 4 : los.some((t) => W.startsWith(t)) ? 5 : 9;
    return [s, w];
  }).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, max).map((x) => x[1]);
};
Card.zoek = zoek;
const bekend = (naam) => herken(naam).a < afd().length;
const vervang = (regel, w) => { const t = regel.trimEnd(), n = ontleed(t).naam; return t.slice(0, t.length - n.length) + w; };
const chip = (actie, v, w, aan) => `<button type="button" class="chip ${aan ? "aan" : ""}" data-a="${actie}" data-v="${esc(v)}">${herken(w).e} ${esc(w)}</button>`;
const bewerk = Card.prototype._a_bewerk;
Object.assign(Card.prototype, {
  _a_bewerk() {
    bewerk.call(this);
    const ta = this.$(".gi"), lab = ta.closest("label");
    lab.insertAdjacentHTML("afterend", '<div class="hulp imis"></div>');
    ta.insertAdjacentHTML("beforebegin", '<div class="isug"></div>');
    this.$(".isug").addEventListener("pointerdown", (e) => e.preventDefault()); // toetsenbord open houden
    ["input", "keyup", "click", "focus"].forEach((x) => ta.addEventListener(x, () => this._ingrHulp()));
    ta.addEventListener("blur", () => setTimeout(() => this.$(".gi") && this._ingrHulp(), 150));
    this._ingrHulp();
  },
  _regel() {
    const ta = this.$(".gi"), v = ta.value, p = ta.selectionStart, van = v.lastIndexOf("\n", p - 1) + 1, e = v.indexOf("\n", p), tot = e < 0 ? v.length : e;
    return { ta, van, tot, tekst: v.slice(van, tot) };
  },
  _ingrHulp() {
    const { ta, van, tekst } = this._regel(), bezig = this.shadowRoot.activeElement === ta, naam = ontleed(tekst).naam;
    const l = bezig ? zoek(naam, 12) : [];
    const sug = l.length ? l.map((w) => chip("ikies", w, w, plat(w) === plat(naam))).join("") : `<span class="hint">${bezig && naam.length > 1 ? "Geen suggestie, je mag het gewoon zo laten staan" : "Typ een ingrediënt en tik een suggestie aan"}</span>`;
    if (this._sug !== sug || !this.$(".isug").innerHTML) { this._sug = sug; this.$(".isug").innerHTML = sug; this.$(".isug").scrollLeft = 0; }
    let pos = 0;
    const mis = ta.value.split("\n").map((r, i) => { const hier = bezig && pos === van; pos += r.length + 1; return { r, i, hier, n: ontleed(netjes(r)).naam }; }).filter((x) => x.n && !x.hier && !bekend(x.n));
    this.$(".imis").innerHTML = mis.length ? `<p class="hint">Niet herkend, komt op je lijst onder "Zonder afdeling". Tik een voorstel aan om het te vervangen, of laat het zo.</p>${mis.map((x) => `<div class="mis"><span>${esc(x.r.trim())}</span>${((s) => (s ? `<div>${s}</div>` : ""))(zoek(x.n, 4).map((w) => chip("imis", `${x.i}|${w}`, w)).join(""))}</div>`).join("")}` : "";
  },
  _a_ikies(w) {
    const { ta, van, tot, tekst } = this._regel(), laatste = tot === ta.value.length;
    ta.setRangeText(vervang(tekst, w) + (laatste ? "\n" : ""), van, tot, "end"); ta.focus(); this._ingrHulp();
  },
  _a_imis(v) {
    const k = v.indexOf("|"), i = +v.slice(0, k), ta = this.$(".gi"), l = ta.value.split("\n");
    l[i] = vervang(l[i], v.slice(k + 1)); ta.value = l.join("\n"); this._ingrHulp();
  },
});
};
window.dispatchEvent(new Event("boodschappen-deel2"));
