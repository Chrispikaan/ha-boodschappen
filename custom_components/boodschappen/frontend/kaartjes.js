/* Losse kaarten voor op een eigen dashboard */
const { FAV, alles: alleProducten, esc, hoofd, netjes, ontleed, zelfde, herken, schotel, leesBakje, leesGerecht, vaakGekocht, fotoUrl, sterren, plat, PLEK, vandaag, iso, laadInfo, laadProducten, toon, inKiezer } = await import(`./kaart.js${new URL(import.meta.url).search}`);

const CSS = `
:host{display:block}:host([hidden]){display:none}
ha-card{height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;overflow:hidden;color:var(--primary-text-color)}
button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer;touch-action:manipulation}
button:focus-visible{outline:2px solid var(--primary-color);outline-offset:-2px;border-radius:12px}
.kop{display:flex;align-items:center;gap:10px;padding:10px;min-height:56px;box-sizing:border-box;width:100%}
.ic{flex:none;width:36px;height:36px;border-radius:18px;display:grid;place-items:center;color:var(--kleur);position:relative;--mdc-icon-size:24px}
.ic::before{content:"";position:absolute;inset:0;border-radius:18px;background:var(--kleur);opacity:.2}
.leeg .ic{color:var(--disabled-text-color,#9e9e9e)}.leeg .ic::before{background:var(--disabled-text-color,#9e9e9e)}
.tx{min-width:0;flex:1}.tx b,.tx span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tx b{font-size:14px;font-weight:500;line-height:20px}.tx span{font-size:12px;line-height:16px;color:var(--secondary-text-color)}
.rijen{padding:0 10px 8px;display:grid}
.rij{display:flex;align-items:center;gap:10px;min-height:44px;width:100%;font-size:14px;border-top:1px solid var(--divider-color)}
.rij .em{flex:none;width:36px;text-align:center;font-size:20px}.rij .nm{flex:1;min-width:0;overflow-wrap:anywhere}.rij .hv{color:var(--secondary-text-color);font-size:12px;flex:none}
.rij ha-icon{color:var(--secondary-text-color);flex:none}
.knoppen{display:flex;flex-wrap:wrap;gap:8px;padding:0 10px 10px}
.kn{min-height:44px;border-radius:22px;padding:4px 16px;background:var(--secondary-background-color,#eee);font-size:14px;font-weight:500;flex:1 0 auto;text-align:center}
.kn.hoofd{background:var(--primary-color);color:var(--text-primary-color,#fff)}.kn.zeker{background:var(--error-color,#db4437);color:#fff}.kn:disabled{opacity:.5;cursor:default}
.banner{display:block;width:100%;height:130px;padding:0}.banner img{display:block;width:100%;height:100%;object-fit:cover}
.tx.groot b{font-size:16px;white-space:normal;line-height:22px}.tx.groot span{white-space:normal}
.ster{color:#f5a623}
`;
const aantalTekst = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;

/* Eén gedeelde bron per lijst of agenda. Home Assistant haalt een verborgen kaart van de pagina, dus de bron blijft luisteren
   en vertelt ook zo'n kaart dat er weer iets te zien is. Een kaart die niet meer bestaat, wordt vanzelf vergeten. */
const BRONNEN = {};
class Bron {
  constructor(soort) { this.soort = soort; this.kaarten = new Set(); this.dag = iso(vandaag()); setInterval(() => { if (this.dag !== iso(vandaag())) { this.dag = iso(vandaag()); this.start(); } }, 60000); }
  volg(kaart, h) {
    this.h = h; if (![...this.kaarten].some((k) => k.deref() === kaart)) this.kaarten.add(new WeakRef(kaart));
    if (!this.sub) this.start();
  }
  async start() {
    const oud = this.sub, beurt = (this.beurt = (this.beurt || 0) + 1); this.sub = true;
    if (typeof oud === "function") oud();
    try {
      this.info = await laadInfo(this.h);
      const van = vandaag(), tot = new Date(van); tot.setDate(tot.getDate() + 7);
      const entity_id = this.info[this.soort], bericht = this.soort === "kalender" ? { type: "calendar/event/subscribe", entity_id, start: van.toISOString(), end: tot.toISOString() } : { type: "todo/item/subscribe", entity_id };
      const stop = await this.h.connection.subscribeMessage((m) => { if (beurt === this.beurt) { this.data = m.items || m.events || []; this.fout = false; this.meld(); } }, bericht);
      if (beurt === this.beurt) this.sub = stop; else stop();
    } catch { // vlak na een herstart is de integratie soms nog niet klaar
      if (beurt !== this.beurt) return;
      this.fout = true; this.meld(); setTimeout(() => beurt === this.beurt && this.start(), 5000);
    }
  }
  meld() { for (const k of this.kaarten) { const kaart = k.deref(); if (kaart) kaart._teken(); else this.kaarten.delete(k); } }
}

/* gedeelde basis; een kaart levert inhoud() en zijn instellingen */
class Kaartje extends HTMLElement {
  setConfig(c) {
    this.c = { ...this.constructor.standaard, ...c };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" }).innerHTML = `<style>${CSS}</style><ha-card></ha-card>`;
      this.shadowRoot.addEventListener("click", (e) => {
        const b = e.target.closest("[data-a]"); if (!b || !this._h) return;
        if (b.dataset.a === "open") this._open(b.dataset.v); else this[`_k_${b.dataset.a}`]?.(b.dataset.v, b);
      });
    }
    this._teken();
  }
  set hass(h) {
    const eerst = !this._h; this._h = h; if (!eerst) return;
    this._bronnen = [this.constructor.bron].flat().map((b) => { const x = (BRONNEN[b] ||= new Bron(b)); x.volg(this, h); return x; }); this._teken();
  }
  set preview(v) { this._preview = v; this._teken(); }
  connectedCallback() { this._teken(); }
  get info() { return this._bronnen?.[0].info; }
  get data() { return this._bronnen?.every((b) => b.data) ? this._bronnen[0].data : null; }
  _van(soort) { return BRONNEN[soort]?.data || []; }
  _meld(message) { this.dispatchEvent(new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: { message } })); }
  async _doe(knop, fn, klaar) { // knop staat uit zolang het bezig is
    if (knop) knop.disabled = true;
    try { const r = await fn(); if (klaar) this._meld(typeof klaar === "function" ? klaar(r) : klaar); return true; } catch (e) { this._meld("Niet gelukt: " + (e?.message || "geen verbinding")); return false; } finally { if (knop) knop.disabled = false; }
  }
  /* eerste tik vraagt "Zeker?", de tweede doet het */
  _zeker(knop) {
    if (knop.classList.contains("zeker")) return true;
    const t = knop.textContent; knop.classList.add("zeker"); knop.textContent = "Zeker?"; setTimeout(() => { if (knop.isConnected) { knop.classList.remove("zeker"); knop.textContent = t; } }, 3000); return false;
  }
  _k_leeg(uid, knop) {
    if (!this._zeker(knop)) return; const b = bakjes().find((x) => x.uid === uid); if (!b) return;
    this._doe(knop, () => this._h.callService("todo", "remove_item", { item: [uid] }, { entity_id: this.info.bakjes }), `Bakje ${b.nr} is weer vrij`);
  }
  _teken() {
    const kaart = this.shadowRoot?.querySelector("ha-card"); if (!kaart || !this.c) return;
    const t = this._bronnen?.some((b) => b.fout) ? { icoon: "mdi:alert-circle-outline", naam: "Niet beschikbaar", sub: "Boodschappen", leeg: true } : this.data ? this.inhoud() : { ...this.constructor.laden, leeg: true };
    kaart.classList.toggle("leeg", !!t.leeg); kaart.style.setProperty("--kleur", t.kleur || "var(--primary-color)");
    if (this._zelf?.(kaart, t)) return;
    const doel = t.doel ? ` data-v="${esc(t.doel)}"` : "";
    kaart.innerHTML = `${t.foto ? `<button class="banner" data-a="open"${doel} aria-label="${esc(t.naam)} openen"><img src="${t.foto}" alt="" onerror="this.parentElement.remove()"></button>` : ""}<button class="kop" data-a="open"${doel}><span class="ic"><ha-icon icon="${t.icoon}"></ha-icon></span><span class="tx ${t.groot ? "groot" : ""}"><b>${esc(t.naam)}</b><span>${esc(t.sub)}</span></span></button>${t.knoppen?.length ? `<div class="knoppen">${t.knoppen.join("")}</div>` : ""}${t.rijen?.length ? `<div class="rijen">${t.rijen.join("")}</div>` : ""}`;
    toon(this, !(this.c.verbergen && t.leeg && !this._preview && !inKiezer(this)));
  }
  _open(doel) {
    if (this.info?.pagina) {
      history.pushState(null, "", `${this.info.pagina}?terug=${encodeURIComponent(location.pathname)}#${doel || this.constructor.tab}`);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    } else this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this.info?.[[this.constructor.bron].flat()[0]] } }));
  }
  _max(l) { const n = Math.max(1, +this.c.aantal || 5); return l.length > n ? [l.slice(0, n), l.length - n] : [l, 0]; }
  _meer(n) { return n ? [`<button class="rij" data-a="open"><span class="em"></span><span class="nm hv">en nog ${n}</span></button>`] : []; }
  getCardSize() { return this.c?.lijst ? 4 : 1; }
  getGridOptions() { return this.c?.lijst ? { columns: 12, min_columns: 6, rows: "auto" } : { columns: 6, min_columns: 4, rows: 1, min_rows: 1 }; }
  static getStubConfig() { return { ...this.standaard }; }
  static getConfigForm() {
    const velden = this.velden;
    return { schema: velden.map(([name, , selector]) => ({ name, selector })), computeLabel: (x) => velden.find((v) => v[0] === x.name)?.[1], computeHelper: (x) => velden.find((v) => v[0] === x.name)?.[3] };
  }
}
const bakjes = () => (BRONNEN.bakjes?.data || []).filter((i) => i.status !== "completed").map(leesBakje).filter(Boolean).sort((a, b) => a.rest - b.rest || a.nr - b.nr);
const menu = () => (BRONNEN.kalender?.data || []).map((e) => {
  const s = e.start?.date || e.start?.dateTime || e.start, d = e.description || "";
  return { naam: e.summary || "", dag: s.length > 10 ? iso(new Date(s)) : s, vers: /^vers koken$/im.test(d), pers: +(d.match(/^personen: *(\d+)/im) || [])[1] || null, opl: /^op boodschappenlijst$/im.test(d) };
}).sort((a, b) => (a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : 0));
const zelfdeNaam = (a, b) => a.toLowerCase().trim() === b.toLowerCase().trim();
const gerecht = (naam) => { const g = (BRONNEN.gerechten?.data || []).find((x) => zelfdeNaam(x.summary, naam)); return g && { uid: g.uid, naam: g.summary, ...leesGerecht(g) }; };
const plus = (n) => { const d = vandaag(); d.setDate(d.getDate() + n); return d; };
const dagNaam = (n) => (n === 0 ? "vandaag" : n === 1 ? "morgen" : plus(n).toLocaleDateString("nl-NL", { weekday: "long" }));
const VERBERG = ["verbergen", "Verbergen als er niets is", { boolean: {} }, "In de bewerkstand blijft de kaart wel zichtbaar."];
const LIJST = (wat) => ["lijst", wat, { boolean: {} }];
const AANTAL = ["aantal", "Hoeveel regels hooguit", { number: { min: 1, max: 30, mode: "box" } }];

class BakjesKaart extends Kaartje {
  static tab = "bakjes"; static bron = "bakjes";
  static laden = { icoon: "mdi:food-takeout-box-outline", naam: "Maaltijden", sub: "Laden…" };
  static standaard = { plek: "vriezer", lijst: false, aantal: 5, verbergen: false };
  static velden = [["plek", "Welke bakjes", { select: { mode: "dropdown", options: [{ value: "vriezer", label: "Vriezer" }, { value: "koelkast", label: "Koelkast" }, { value: "alles", label: "Vriezer en koelkast" }, { value: "vrij", label: "Lege bakjes" }] } }], LIJST("Ook tonen welke maaltijden het zijn"), AANTAL, VERBERG];
  inhoud() {
    if (this.c.plek === "vrij") {
      const max = this.info.aantal_bakjes, vol = new Set(bakjes().map((b) => b.nr)), vrij = Array.from({ length: max }, (_, i) => i + 1).filter((n) => !vol.has(n));
      return { icoon: "mdi:food-takeout-box-outline", kleur: "var(--teal-color,#009688)", leeg: !vrij.length, naam: vrij.length ? `${aantalTekst(vrij.length, "bakje", "bakjes")} vrij` : "Alle bakjes zijn vol", sub: `Van de ${max}`,
        rijen: this.c.lijst && vrij.length ? [`<button class="rij" data-a="open"><span class="nm">Nummer ${vrij.join(", ")}</span></button>`] : [] };
    }
    const alles = this.c.plek === "alles", b = this.data.filter((i) => i.status !== "completed").map(leesBakje).filter((x) => x && (alles || x.plek === this.c.plek)).sort((x, y) => x.rest - y.rest || x.nr - y.nr);
    const [l, meer] = this._max(b), vr = b.filter((x) => x.plek === "vriezer").length;
    return {
      icoon: { vriezer: "mdi:snowflake", koelkast: "mdi:fridge-outline" }[this.c.plek] || "mdi:food-takeout-box-outline", kleur: "var(--light-blue-color,#03a9f4)", leeg: !b.length,
      naam: b.length ? aantalTekst(b.length, "maaltijd", "maaltijden") : "Geen maaltijden",
      sub: alles ? (b.length ? `${vr} in de vriezer, ${b.length - vr} in de koelkast` : "In de vriezer en koelkast") : `In de ${this.c.plek}`,
      rijen: this.c.lijst ? [...l.map((x) => `<button class="rij" data-a="open"><span class="em" aria-hidden="true">${schotel(x.naam)}</span><span class="nm">${esc(x.naam)}</span><span class="hv">${alles ? PLEK[x.plek] + " " : ""}Bakje ${x.nr}</span></button>`), ...this._meer(meer)] : [],
    };
  }
}

class LijstKaart extends Kaartje {
  connectedCallback() { // de plaatjes komen uit de productenlijst, die later kan binnenkomen
    super.connectedCallback(); this._prod = () => { laadProducten(); this._teken(); };
    window.addEventListener("boodschappen-data", this._prod); if (window.BOODSCHAPPEN_DATA) this._prod();
  }
  disconnectedCallback() { window.removeEventListener("boodschappen-data", this._prod); }
  static tab = "lijst"; static bron = "lijst";
  static laden = { icoon: "mdi:cart-outline", naam: "Boodschappen", sub: "Laden…" };
  static standaard = { lijst: false, aantal: 5, verbergen: false };
  static velden = [LIJST("Ook tonen welke producten het zijn"), AANTAL, VERBERG];
  inhoud() {
    const open = this.data.filter((i) => i.status !== "completed"), mand = this.data.length - open.length, [l, meer] = this._max(open);
    return {
      icoon: open.length || !mand ? "mdi:cart-outline" : "mdi:cart-check", kleur: "var(--green-color,#4caf50)", leeg: !this.data.length,
      naam: open.length ? aantalTekst(open.length, "product", "producten") : mand ? "Alles in je mandje" : "Niets te halen",
      sub: open.length ? `Te halen${mand ? `, ${mand} in je mandje` : ""}` : mand ? aantalTekst(mand, "product", "producten") : "Boodschappenlijst",
      rijen: this.c.lijst ? [...l.map((i) => { const p = ontleed(i.summary), hoeveel = p.n == null ? "" : i.summary.trim().slice(0, i.summary.trim().length - p.naam.length).trim();
        return `<button class="rij" data-a="vink" data-v="${esc(i.uid)}" aria-label="${esc(i.summary)} in je mandje leggen"><span class="em" aria-hidden="true">${herken(p.naam).e}</span><span class="nm">${esc(hoofd(p.naam))}</span><span class="hv">${esc(hoeveel)}</span><ha-icon icon="mdi:circle-outline"></ha-icon></button>`; }), ...this._meer(meer)] : [],
    };
  }
  async _k_vink(uid) {
    try { await this._h.callService("todo", "update_item", { item: uid, status: "completed" }, { entity_id: this.info.lijst }); }
    catch (e) { this.dispatchEvent(new CustomEvent("hass-notification", { bubbles: true, composed: true, detail: { message: "Niet gelukt: " + (e?.message || "geen verbinding") } })); }
  }
}

class MenuKaart extends Kaartje {
  static tab = "planning"; static bron = "kalender";
  static laden = { icoon: "mdi:silverware-fork-knife", naam: "Vandaag eten", sub: "Laden…" };
  static standaard = { lijst: false, verbergen: false };
  static velden = [LIJST("Ook de komende zes dagen tonen"), VERBERG];
  inhoud() {
    const nu = iso(vandaag()), l = menu();
    const van = l.filter((e) => e.dag <= nu), later = l.filter((e) => e.dag > nu);
    return {
      icoon: "mdi:silverware-fork-knife", kleur: "var(--orange-color,#ff9800)", leeg: this.c.lijst ? !l.length : !van.length,
      naam: van.length ? van.map((e) => e.naam).join(" en ") : "Nog niets gepland", sub: "Vandaag eten",
      rijen: this.c.lijst ? later.map((e) => `<button class="rij" data-a="open"><span class="em" aria-hidden="true">${schotel(e.naam)}</span><span class="nm">${esc(e.naam)}</span><span class="hv">${new Date(`${e.dag}T12:00`).toLocaleDateString("nl-NL", { weekday: "long" })}</span></button>`) : [],
    };
  }
}

/* wat al (bijna) te lang ligt */
class OpmakenKaart extends Kaartje {
  static tab = "bakjes"; static bron = "bakjes";
  static laden = { icoon: "mdi:timer-sand", naam: "Eerst opmaken", sub: "Laden…" };
  static standaard = { altijd: false, verbergen: true };
  static velden = [["altijd", "Altijd de oudste maaltijd tonen", { boolean: {} }, "Uit: alleen als iets langer dan 2 dagen in de koelkast of 3 maanden in de vriezer ligt."], VERBERG];
  inhoud() {
    const l = bakjes().filter((b) => b.datum && (this.c.altijd || b.rest <= 0)), b = l[0], basis = { icoon: "mdi:timer-sand", kleur: "var(--deep-orange-color,#ff6f22)" };
    if (!b) return { ...basis, leeg: true, naam: "Niets hoeft op", sub: "Eerst opmaken" };
    const n = Math.round((vandaag() - b.datum) / 864e5), duur = n < 1 ? "sinds vandaag" : n < 60 ? `al ${aantalTekst(n, "dag", "dagen")}` : `al ${Math.round(n / 30.4)} maanden`;
    return { ...basis, naam: b.naam, sub: `Bakje ${b.nr}, ${duur} in de ${b.plek}`, groot: true, knoppen: [`<button class="kn" data-a="leeg" data-v="${esc(b.uid)}">Opgegeten</button>`],
      rijen: l.slice(1, 3).map((x) => `<button class="rij" data-a="open"><span class="em" aria-hidden="true">${schotel(x.naam)}</span><span class="nm">${esc(x.naam)}</span><span class="hv">${PLEK[x.plek]} Bakje ${x.nr}</span></button>`).concat(l.length > 3 ? this._meer(l.length - 3) : []) };
  }
  getCardSize() { return 2; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
}

/* het gerecht van vandaag, met alles wat je nodig hebt om te beginnen */
class KokenKaart extends Kaartje {
  static tab = "planning"; static bron = ["kalender", "gerechten", "bakjes"];
  static laden = { icoon: "mdi:chef-hat", naam: "Vandaag koken", sub: "Laden…" };
  static standaard = { foto: true, timers: true, verbergen: false };
  static velden = [["foto", "Foto van het gerecht tonen", { boolean: {} }], ["timers", "Kookwekkers van het gerecht tonen", { boolean: {} }], VERBERG];
  inhoud() {
    const l = menu().filter((e) => e.dag <= iso(vandaag())), e = l[0], basis = { icoon: "mdi:chef-hat", kleur: "var(--orange-color,#ff9800)", groot: true };
    if (!e) return { ...basis, groot: false, leeg: true, naam: "Nog niets gepland", sub: "Vandaag eten", doel: `planning/dag/${iso(vandaag())}`, knoppen: [`<button class="kn" data-a="open" data-v="planning/dag/${iso(vandaag())}">Kies wat je gaat eten</button>`] };
    const g = gerecht(e.naam), bak = e.vers ? null : bakjes().find((b) => zelfdeNaam(b.naam, e.naam)), pers = e.pers || (g && (this.info.personen || g.basis)), kn = [];
    if (bak) kn.push(`<button class="kn" data-a="leeg" data-v="${esc(bak.uid)}">Bakje ${bak.nr} is op</button>`);
    if (g) {
      kn.push(`<button class="kn ${bak ? "" : "hoofd"}" data-a="open" data-v="gerechten/koken/${encodeURIComponent(g.uid)}/${pers}">Recept</button>`);
      if (!bak) kn.push(e.opl ? '<button class="kn" disabled>✓ Op je lijst</button>' : `<button class="kn" data-a="oplijst">Op de lijst</button>`);
      if (!bak && this.c.timers) g.timers.slice(0, 6).forEach((t, i) => kn.push(`<button class="kn" data-a="timer" data-v="${i}">⏲️ ${esc(t.naam)}, ${String(t.min).replace(".", ",")} min</button>`));
    }
    if (!bak) kn.push(`<button class="kn" data-a="open" data-v="gerechten/klaar/${encodeURIComponent(e.naam)}">Klaar met koken</button>`);
    return { ...basis, naam: e.naam, sub: bak ? `Vandaag, uit bakje ${bak.nr} in de ${bak.plek}` : g ? `Vandaag koken voor ${pers}` : "Vandaag eten", foto: this.c.foto && fotoUrl(g?.info.foto), knoppen: kn, doel: g && !bak ? `gerechten/koken/${encodeURIComponent(g.uid)}/${pers}` : null,
      rijen: l.slice(1).map((x) => `<button class="rij" data-a="open"><span class="em" aria-hidden="true">${schotel(x.naam)}</span><span class="nm">${esc(x.naam)}</span><span class="hv">Ook vandaag</span></button>`) };
  }
  _nu() { const e = menu().find((x) => x.dag <= iso(vandaag())); return { e, g: e && gerecht(e.naam) }; }
  _k_oplijst(_, knop) {
    const { e, g } = this._nu(); if (!g) return;
    this._doe(knop, () => this._h.callService("boodschappen", "gerecht_op_lijst", { gerecht: g.naam, personen: e.pers || this.info.personen || g.basis, dag: e.dag }, undefined, false, true), (r) => (r?.response?.op_de_lijst.length ? `De boodschappen voor ${g.naam} staan op je lijst` : "Je hebt alles al in huis"));
  }
  _k_timer(i, knop) { const t = this._nu().g?.timers[+i]; if (t) this._doe(knop, () => this._h.callService("boodschappen", "kooktimer_starten", { naam: t.naam, minuten: t.min }, undefined, false), `${t.naam}: ${String(t.min).replace(".", ",")} minuten gestart`); }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
}

/* een idee uit je eigen gerechten of bakjes */
class IdeeKaart extends Kaartje {
  static tab = "gerechten"; static bron = ["gerechten", "bakjes", "kalender"];
  static laden = { icoon: "mdi:lightbulb-on-outline", naam: "Wat eten we?", sub: "Laden…" };
  static standaard = { uit: "beide", foto: true };
  static velden = [["uit", "Kiezen uit", { select: { mode: "dropdown", options: [{ value: "beide", label: "Gerechten en bakjes" }, { value: "gerechten", label: "Alleen gerechten" }, { value: "bakjes", label: "Alleen bakjes" }] } }], ["foto", "Foto van het gerecht tonen", { boolean: {} }]];
  _mogelijk() {
    const uit = this.c.uit, m = new Map(), dagen = (n) => { const d = this.laatst?.[n.toLowerCase().trim()]; return d ? Math.round((vandaag() - new Date(`${d}T00:00`)) / 864e5) : 60; };
    if (uit !== "gerechten") bakjes().forEach((b) => { const k = b.naam.toLowerCase().trim(); if (!m.has(k)) m.set(k, { naam: b.naam, bak: b, gewicht: b.rest <= 14 ? 6 : 3 }); });
    if (uit !== "bakjes") this._van("gerechten").forEach((x) => { const k = x.summary.toLowerCase().trim(); if (!m.has(k)) { const s = leesGerecht(x).info.sterren || 3, d = dagen(x.summary); m.set(k, { naam: x.summary, gewicht: s * Math.min(3, 0.3 + d / 20), kort: d < 7 }); } });
    const gepland = menu().map((e) => e.naam.toLowerCase().trim()), l = [...m.values()].filter((x) => !gepland.includes(x.naam.toLowerCase().trim())), ver = l.filter((x) => !x.kort);
    return ver.length ? ver : l;
  }
  _kies() { // beter beoordeeld en langer geleden geeft meer kans
    let l = this._mogelijk(); this.gehad ||= [];
    if (l.every((x) => this.gehad.includes(x.naam))) this.gehad = this.keus && l.length > 1 ? [this.keus] : [];
    l = l.filter((x) => !this.gehad.includes(x.naam)); let r = Math.random() * l.reduce((a, x) => a + x.gewicht, 0);
    const x = l.find((y) => (r -= y.gewicht) <= 0) || l[0]; this.keus = x?.naam; if (x) this.gehad.push(x.naam); return x;
  }
  _dagen() { const bezet = new Set(menu().map((e) => e.dag)); return [0, 1, 2, 3, 4, 5, 6].filter((n) => !bezet.has(iso(plus(n)))).slice(0, 2); }
  inhoud() {
    if (this.laatst === undefined) { this.laatst = null; this._h.callWS({ type: "boodschappen/laatst_gegeten" }).then((l) => { this.laatst = l; this._teken(); }).catch(() => {}); }
    const l = this._mogelijk(), x = l.find((y) => y.naam === this.keus) || this._kies(), basis = { icoon: "mdi:lightbulb-on-outline", kleur: "var(--amber-color,#ffc107)" };
    if (!x) return { ...basis, leeg: true, naam: "Wat eten we?", sub: this.c.uit === "bakjes" ? "Er is geen maaltijd over om te kiezen" : "Voeg gerechten toe voor een idee" };
    const g = gerecht(x.naam), n = g?.info.sterren;
    return { ...basis, groot: true, naam: x.naam, sub: `Idee${x.bak ? `: nog in bakje ${x.bak.nr}, ${x.bak.plek}` : " uit je gerechten"}${n ? `  ${sterren(n)}` : ""}`, foto: this.c.foto && fotoUrl(g?.info.foto), doel: x.bak ? "bakjes" : g && `gerechten/open/${encodeURIComponent(g.uid)}`,
      knoppen: [l.length > 1 ? '<button class="kn" data-a="anders">Iets anders</button>' : "", ...this._dagen().map((d, i) => `<button class="kn ${i ? "" : "hoofd"}" data-a="plan" data-v="${iso(plus(d))}">${hoofd(dagNaam(d))}</button>`)] };
  }
  _k_anders() { this._kies(); this._teken(); }
  async _k_plan(dag, knop) {
    const naam = this.keus, g = gerecht(naam), d = new Date(`${dag}T12:00`); d.setDate(d.getDate() + 1); const n = [0, 1, 2, 3, 4, 5, 6].find((x) => iso(plus(x)) === dag);
    await this._doe(knop, () => this._h.callWS({ type: "calendar/event/create", entity_id: this.info.kalender, event: { summary: naam, dtstart: dag, dtend: iso(d), ...(g ? { description: `Personen: ${this.info.personen || g.basis}` } : {}) } }), `${naam} staat ${dagNaam(n ?? 0)} op het menu`);
  }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
}

/* zeven dagen naast elkaar, of onder elkaar als er weinig ruimte is */
class WeekKaart extends Kaartje {
  static tab = "planning"; static bron = ["kalender", "gerechten"];
  static laden = { icoon: "mdi:calendar-week", naam: "Weekmenu", sub: "Laden…" };
  static standaard = { foto: true };
  static velden = [["foto", "Foto's van gerechten tonen", { boolean: {} }]];
  inhoud() { return { icoon: "mdi:calendar-week", naam: "Weekmenu", sub: "" }; }
  _zelf(kaart) {
    if (!this.data || this._bronnen.some((b) => b.fout)) return false;
    const m = menu(), nu = iso(vandaag());
    kaart.innerHTML = `<style>ha-card{container-type:inline-size;justify-content:flex-start}.week{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;padding:10px;flex:1}
      .d{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;border-radius:14px;padding:10px 6px;background:var(--secondary-background-color);text-align:center;font-size:14px;line-height:1.25;border:2px solid transparent;box-sizing:border-box}
      .d.nu{border-color:var(--primary-color)}.d.geen{background:none;border:2px dashed var(--divider-color);color:var(--secondary-text-color)}.d.geen.nu{border-color:var(--primary-color)}
      .d .w{font-size:12px;color:var(--secondary-text-color)}.d .w b{color:var(--primary-text-color);font-weight:500}.d .em{font-size:30px;line-height:52px;height:52px}.d img{width:100%;height:52px;object-fit:cover;border-radius:8px;display:block}.d .nm{overflow-wrap:anywhere;hyphens:auto;max-width:100%}
      @container (max-width:619px){.week{grid-template-columns:1fr;gap:6px}.d{display:grid;grid-template-columns:64px 44px 1fr;text-align:left;padding:4px 10px;min-height:48px;gap:10px}.d .em{font-size:24px;line-height:36px;height:36px;text-align:center}.d img{height:36px}.d .w{font-size:13px}}</style>
      <div class="week" lang="nl">${[0, 1, 2, 3, 4, 5, 6].map((n) => {
        const d = plus(n), s = iso(d), e = m.filter((x) => (n ? x.dag === s : x.dag <= nu)), f = this.c.foto && e[0] && fotoUrl(gerecht(e[0].naam)?.info.foto);
        return `<button class="d ${n ? "" : "nu"} ${e.length ? "" : "geen"}" data-a="open" data-v="${e.length ? "planning" : `planning/dag/${s}`}" aria-label="${d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })}: ${e.length ? esc(e.map((x) => x.naam).join(" en ")) : "nog niets, tik om te kiezen"}"><span class="w">${hoofd(d.toLocaleDateString("nl-NL", { weekday: "short" }))} <b>${d.getDate()}</b></span>${f ? `<img src="${f}" alt="" onerror="this.remove()">` : `<span class="em" aria-hidden="true">${e.length ? schotel(e[0].naam) : "+"}</span>`}<span class="nm">${e.length ? esc(e.map((x) => x.naam).join(" en ")) : "Kiezen"}</span></button>`;
      }).join("")}</div>`;
    toon(this, true); return true;
  }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: "full", min_columns: 6, rows: "auto" }; }
}

/* producten met één tik op de lijst, of zelf typen */
class ToevoegenKaart extends LijstKaart {
  static bron = ["lijst", "instellingen"];
  static laden = { icoon: "mdi:cart-plus", naam: "Toevoegen", sub: "Laden…" };
  static standaard = { invoer: true, producten: "", aantal: 8 };
  static velden = [["invoer", "Veld om zelf een product te typen", { boolean: {} }], ["producten", "Vaste knoppen", { text: {} }, "Bijvoorbeeld: melk, brood, 6 eieren. Leeg: wat je vaak koopt."], ["aantal", "Hoeveel knoppen", { number: { min: 0, max: 30, mode: "box" } }]];
  inhoud() { return { icoon: "mdi:cart-plus", naam: "Toevoegen", sub: "" }; }
  _knoppen() {
    const zelf = String(this.c.producten || "").split(/,(?!\d)|;|\n/).map(netjes).filter(Boolean), n = Math.max(0, Math.min(30, this.c.aantal ?? 8));
    if (zelf.length) return zelf.slice(0, 30);
    const r = (this._van("instellingen").find((i) => i.summary === "Aankopen")?.description || "").split("\n").filter(Boolean), v = vaakGekocht(r);
    return [...v, ...FAV.filter((f) => !v.some((x) => zelfde(x, f)))].slice(0, n);
  }
  _zelf(kaart) {
    if (!this.data || this._bronnen.some((b) => b.fout)) return (this._vorm = null), false;
    const vorm = `${!!this.c.invoer}`;
    if (this._vorm !== vorm || !kaart.querySelector(".toe")) { // het invoerveld blijft staan, zodat je kunt doortypen als de lijst verandert
      this._vorm = vorm;
      kaart.innerHTML = `<style>.toe{padding:12px;display:grid;grid-template-columns:minmax(0,1fr);gap:10px}.toe form{display:flex;gap:8px}.toe input{flex:1;min-width:0;box-sizing:border-box;height:48px;border-radius:24px;border:1px solid var(--divider-color);background:var(--secondary-background-color);color:var(--primary-text-color);font:inherit;font-size:16px;padding:0 18px}
        .toe form button{width:48px;height:48px;border-radius:24px;flex:none;display:grid;place-items:center;background:var(--primary-color);color:var(--text-primary-color,#fff)}
        .pr{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}.pr:empty,.sg:empty{display:none}.pr button{min-height:76px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;border-radius:14px;background:var(--secondary-background-color);font-size:13px;line-height:1.25;padding:8px 4px;border:2px solid transparent;overflow-wrap:anywhere;hyphens:auto;box-sizing:border-box}
        .pr button.op{border-color:var(--success-color,#43a047)}.pr .em{font-size:26px;line-height:1}.sg{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}.sg button{flex:none;height:44px;border-radius:22px;padding:0 14px;background:var(--secondary-background-color);font-size:14px}</style>
        <div class="toe" lang="nl">${this.c.invoer ? '<form><input placeholder="Wat heb je nodig?" aria-label="Product toevoegen" autocomplete="off" enterkeyhint="done" maxlength="200"><button aria-label="Toevoegen"><ha-icon icon="mdi:plus"></ha-icon></button></form><div class="sg"></div>' : ""}<div class="pr"></div></div>`;
      const veld = kaart.querySelector("input");
      kaart.querySelector("form")?.addEventListener("submit", (e) => { e.preventDefault(); const l = veld.value.split(/,(?!\d)|;/).map(netjes).filter(Boolean); veld.value = ""; this._hulp(); this._erbij(l); });
      veld?.addEventListener("input", () => this._hulp());
      kaart.querySelector(".sg")?.addEventListener("pointerdown", (e) => e.preventDefault());
    }
    const open = this.data.filter((i) => i.status !== "completed").map((i) => ontleed(i.summary).naam);
    kaart.querySelector(".pr").innerHTML = this._knoppen().map((p) => { const n = ontleed(p).naam, op = open.some((o) => zelfde(o, n)); return `<button data-a="erbij" data-v="${esc(p)}" class="${op ? "op" : ""}" aria-label="${esc(p)}${op ? ", staat op de lijst" : " toevoegen"}"><span class="em" aria-hidden="true">${herken(n).e}</span><span>${op ? "✓ " : ""}${esc(hoofd(p))}</span></button>`; }).join("");
    toon(this, true); return true;
  }
  _hulp() {
    const v = this.shadowRoot.querySelector("input"), vak = this.shadowRoot.querySelector(".sg"), t = v.value.split(/,(?!\d)|;/).pop().trim(), naam = ontleed(t).naam, q = plat(naam), voor = t.slice(0, t.length - naam.length);
    const l = q.length < 2 ? [] : alleProducten().map((p) => { const x = plat(p); return [x === q ? 0 : x.startsWith(q) ? 1 : p.split(" ").some((w) => w.startsWith(naam.toLowerCase())) ? 2 : 9, p]; }).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, 8);
    vak.innerHTML = l.map(([, p]) => `<button type="button" data-a="suggestie" data-v="${esc(voor + p)}">${herken(p).e} ${esc(p)}</button>`).join("");
  }
  _k_suggestie(p) { const v = this.shadowRoot.querySelector("input"), eerder = v.value.split(/,(?!\d)|;/).slice(0, -1).map(netjes).filter(Boolean); v.value = ""; this._hulp(); this._erbij([...eerder, p]); }
  _k_erbij(p) {
    const n = ontleed(p).naam; if (this.data.some((i) => i.status !== "completed" && zelfde(ontleed(i.summary).naam, n))) return this._meld(`${hoofd(n)} staat al op je lijst`);
    this._erbij([p]);
  }
  _erbij(l) {
    if (!l.length) return;
    this._doe(null, async () => { const uit = []; for (const product of l) uit.push((await this._h.callService("boodschappen", "product_toevoegen", { product }, undefined, false, true)).response); return uit; },
      (r) => (r.length === 1 ? `${hoofd(r[0].product)} ${{ nieuw: "toegevoegd", opgeteld: "opgeteld bij wat er al stond", stond_er_al: "staat al op je lijst" }[r[0].resultaat]}` : `${r.length} producten toegevoegd`));
  }
  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: "auto" }; }
}

window.customCards = window.customCards || [];
const eigenLijst = (h, id, naam) => id.startsWith("todo.") && h.entities?.[id]?.platform === "boodschappen" && naam.test(id), kalender = (h, id) => id.startsWith("calendar.") && h.entities?.[id]?.platform === "boodschappen";
const boodschappenLijst = (h, id) => ["shopping_list", "boodschappen"].includes(h.entities?.[id]?.platform) && /^todo\.(shopping_list|boodschappen_?lijst)/.test(id);
for (const [type, klas, name, description, past] of [
  ["boodschappen-bakjes-card", BakjesKaart, "Boodschappen: maaltijden op voorraad", "Hoeveel maaltijden er in de vriezer of koelkast staan", (h, id) => eigenLijst(h, id, /bakjes/)],
  ["boodschappen-lijst-card", LijstKaart, "Boodschappen: aantal producten", "Hoeveel producten je nog moet halen en wat er al in je mandje ligt", boodschappenLijst],
  ["boodschappen-menu-card", MenuKaart, "Boodschappen: vandaag eten", "Wat er vandaag en de komende dagen op het menu staat", kalender],
  ["boodschappen-toevoegen-card", ToevoegenKaart, "Boodschappen: snel toevoegen", "Zet met één tik een product op je lijst, of typ het zelf", boodschappenLijst],
  ["boodschappen-opmaken-card", OpmakenKaart, "Boodschappen: eerst opmaken", "Welke maaltijd te lang in de koelkast of vriezer ligt. Onzichtbaar als er niets op hoeft", (h, id) => eigenLijst(h, id, /bakjes/)],
  ["boodschappen-koken-card", KokenKaart, "Boodschappen: vandaag koken", "Het gerecht van vandaag, met recept, boodschappen en kookwekkers", kalender],
  ["boodschappen-idee-card", IdeeKaart, "Boodschappen: wat eten we?", "Een idee uit je eigen gerechten of bakjes, dat je meteen kunt inplannen", (h, id) => eigenLijst(h, id, /gerechten/)],
  ["boodschappen-week-card", WeekKaart, "Boodschappen: weekmenu", "Wat je de komende zeven dagen eet. Tik op een lege dag om iets te kiezen", kalender],
]) {
  if (customElements.get(type)) continue;
  customElements.define(type, klas);
  window.customCards.push({ type, name, description, preview: true, getEntitySuggestion: (h, id) => (past(h, id) ? { config: { type: `custom:${type}`, ...klas.standaard } } : null) });
}
