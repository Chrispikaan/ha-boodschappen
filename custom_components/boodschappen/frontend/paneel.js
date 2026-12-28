/* Pagina in de zijbalk: laadt de kaart en vult er het hele scherm mee */
const v = new URL(import.meta.url).search;
const klaar = Promise.all(["producten", "kaart", "deel2", "deel3"].map((f) => import(`./${f}.js${v}`))).then(() => customElements.whenDefined("boodschappen-card"));

class BoodschappenPaneel extends HTMLElement {
  connectedCallback() {
    if (this._kaart) return this._terug();
    if (this._bezig) return;
    this._bezig = true;
    this.style.cssText = "display:block;height:100%;box-sizing:border-box;background:var(--primary-background-color);padding:var(--safe-area-inset-top,0px) var(--safe-area-inset-right,0px) 0 var(--safe-area-inset-left,0px)";
    klaar.then(() => {
      this._kaart = document.createElement("boodschappen-card");
      this._kaart.setConfig({ menu: true });
      this._terug(); this._zet(); this.append(this._kaart);
    });
  }
  _terug() { // /boodschappen?terug=/dashboard-tablet/0 geeft een huisje dat daarheen teruggaat
    const t = new URLSearchParams(location.search).get("terug") || "";
    this._kaart.c.terug = /^\/(?![/\\])/.test(t) ? t : {};
    if (this._kaart._h) this._kaart._terugknop();
  }
  set hass(h) { this._h = h; this._zet(); }
  set narrow(n) { this._smal = n; this._zet(); }
  _zet() { if (this._kaart && this._h) { this._kaart.smal = this._smal; this._kaart.hass = this._h; } }
}
if (!customElements.get("boodschappen-paneel")) customElements.define("boodschappen-paneel", BoodschappenPaneel);
