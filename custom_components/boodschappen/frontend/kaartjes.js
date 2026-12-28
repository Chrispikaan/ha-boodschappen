/* Kleine kaarten voor op een eigen dashboard: maaltijden op voorraad, boodschappenlijst en weekmenu */
const { esc, hoofd, ontleed, herken, schotel, leesBakje, PLEK, vandaag, iso, laadInfo, laadProducten, toon } = await import(`./kaart.js${new URL(import.meta.url).search}`);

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
        if (b.dataset.a === "open") this._open(); else this._vink(b.dataset.v);
      });
    }
    this._teken();
  }
  set hass(h) {
    const eerst = !this._h; this._h = h; if (!eerst) return;
    this._bron = BRONNEN[this.constructor.bron] ||= new Bron(this.constructor.bron); this._bron.volg(this, h); this._teken();
  }
  set preview(v) { this._preview = v; this._teken(); }
  connectedCallback() { this._teken(); }
  get info() { return this._bron?.info; }
  get data() { return this._bron?.data; }
  _teken() {
    const kaart = this.shadowRoot?.querySelector("ha-card"); if (!kaart || !this.c) return;
    const t = this._bron?.fout ? { icoon: "mdi:alert-circle-outline", naam: "Niet beschikbaar", sub: "Boodschappen", leeg: true } : this.data ? this.inhoud() : { ...this.constructor.laden, leeg: true };
    kaart.classList.toggle("leeg", !!t.leeg); kaart.style.setProperty("--kleur", t.kleur || "var(--primary-color)");
    kaart.innerHTML = `<button class="kop" data-a="open"><span class="ic"><ha-icon icon="${t.icoon}"></ha-icon></span><span class="tx"><b>${esc(t.naam)}</b><span>${esc(t.sub)}</span></span></button>${t.rijen?.length ? `<div class="rijen">${t.rijen.join("")}</div>` : ""}`;
    toon(this, !(this.c.verbergen && t.leeg && !this._preview));
  }
  _open() {
    if (this.info?.pagina) {
      history.pushState(null, "", `${this.info.pagina}?terug=${encodeURIComponent(location.pathname)}#${this.constructor.tab}`);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    } else this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this.info?.[this.constructor.bron] } }));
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
const VERBERG = ["verbergen", "Verbergen als er niets is", { boolean: {} }, "In de bewerkstand blijft de kaart wel zichtbaar."];
const LIJST = (wat) => ["lijst", wat, { boolean: {} }];
const AANTAL = ["aantal", "Hoeveel regels hooguit", { number: { min: 1, max: 30, mode: "box" } }];

class BakjesKaart extends Kaartje {
  static tab = "bakjes"; static bron = "bakjes";
  static laden = { icoon: "mdi:food-takeout-box-outline", naam: "Maaltijden", sub: "Laden…" };
  static standaard = { plek: "vriezer", lijst: false, aantal: 5, verbergen: false };
  static velden = [["plek", "Welke bakjes", { select: { mode: "dropdown", options: [{ value: "vriezer", label: "Vriezer" }, { value: "koelkast", label: "Koelkast" }, { value: "alles", label: "Vriezer en koelkast" }] } }], LIJST("Ook tonen welke maaltijden het zijn"), AANTAL, VERBERG];
  inhoud() {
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
  async _vink(uid) {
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
    const nu = iso(vandaag()), l = this.data.map((e) => { const s = e.start?.date || e.start?.dateTime || e.start; return { naam: e.summary || "", dag: s.length > 10 ? iso(new Date(s)) : s }; }).sort((a, b) => (a.dag < b.dag ? -1 : a.dag > b.dag ? 1 : 0));
    const van = l.filter((e) => e.dag <= nu), later = l.filter((e) => e.dag > nu);
    return {
      icoon: "mdi:silverware-fork-knife", kleur: "var(--orange-color,#ff9800)", leeg: this.c.lijst ? !l.length : !van.length,
      naam: van.length ? van.map((e) => e.naam).join(" en ") : "Nog niets gepland", sub: "Vandaag eten",
      rijen: this.c.lijst ? later.map((e) => `<button class="rij" data-a="open"><span class="em" aria-hidden="true">${schotel(e.naam)}</span><span class="nm">${esc(e.naam)}</span><span class="hv">${new Date(`${e.dag}T12:00`).toLocaleDateString("nl-NL", { weekday: "long" })}</span></button>`) : [],
    };
  }
}

window.customCards = window.customCards || [];
for (const [type, klas, name, description, past] of [
  ["boodschappen-bakjes-card", BakjesKaart, "Boodschappen: maaltijden op voorraad", "Hoeveel maaltijden er in de vriezer of koelkast staan", (h, id) => id.startsWith("todo.") && h.entities?.[id]?.platform === "boodschappen" && /bakjes/.test(id)],
  ["boodschappen-lijst-card", LijstKaart, "Boodschappen: aantal producten", "Hoeveel producten je nog moet halen en wat er al in je mandje ligt", (h, id) => ["shopping_list", "boodschappen"].includes(h.entities?.[id]?.platform) && /^todo\.(shopping_list|boodschappen_?lijst)/.test(id)],
  ["boodschappen-menu-card", MenuKaart, "Boodschappen: vandaag eten", "Wat er vandaag en de komende dagen op het menu staat", (h, id) => id.startsWith("calendar.") && h.entities?.[id]?.platform === "boodschappen"],
]) {
  if (customElements.get(type)) continue;
  customElements.define(type, klas);
  window.customCards.push({ type, name, description, preview: true, getEntitySuggestion: (h, id) => (past(h, id) ? { config: { type: `custom:${type}`, ...klas.standaard } } : null) });
}
