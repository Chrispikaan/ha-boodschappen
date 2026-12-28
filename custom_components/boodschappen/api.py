"""Vragen van de kaart die niet via een takenlijst of agenda kunnen."""

from collections.abc import Awaitable, Callable
import functools
from typing import Any

import probatio

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from . import kopie
from .acties import _entry, _ingredient, _regels, herhaal_nu
from .const import DOMAIN
from .fotos import NAAM as FOTO
from .recepten import lees_info, zet_info
from .weblink import LinkFout, haal, lees_pagina

type Antwoord = Callable[[HomeAssistant, dict[str, Any]], Awaitable[Any]]


def _ws(naam: str, velden: dict[Any, Any], beheerder: bool = False) -> Callable[[Antwoord], Any]:
    """Maak van een functie een opdracht, met leesbare fouten."""

    def _maak(functie: Antwoord) -> Any:
        @functools.wraps(functie)
        async def _doe(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
            try:
                connection.send_result(msg["id"], await functie(hass, msg))
            except (HomeAssistantError, LinkFout, kopie.KopieFout) as fout:
                connection.send_error(msg["id"], "mislukt", str(fout))

        opdracht = websocket_api.async_response(_doe)
        if beheerder:
            opdracht = websocket_api.require_admin(opdracht)
        return websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/{naam}", **velden})(opdracht)

    return _maak


@_ws("recept_van_link", {probatio.Required("link"): probatio.All(str, probatio.Length(max=4000))})
async def recept_van_link(hass: HomeAssistant, msg: dict[str, Any]) -> dict[str, Any]:
    """Lees een recept van een website. Er wordt nog niets opgeslagen."""
    producten = _entry(hass).runtime_data.producten
    url, pagina = await haal(msg["link"])
    r = await hass.async_add_executor_job(lees_pagina, pagina)
    return {
        **r,
        "ingredienten": [_ingredient(i, producten) for i in _regels(r["ingredienten"])],
        "bereiding": _regels(r["bereiding"]),
        "bron": url,
    }


@_ws("laatst_gegeten", {})
async def laatst_gegeten(hass: HomeAssistant, msg: dict[str, Any]) -> dict[str, str]:
    """Per gerecht de laatste dag: volgens de planning of omdat je op Klaar met koken tikte."""
    opslag = _entry(hass).runtime_data.opslag
    nu = dt_util.now().date().isoformat()
    uit: dict[str, str] = {}
    paren = [(r["naam"], r["start"][:10]) for r in opslag.weekmenu]
    paren += [(g["naam"], lees_info(g.get("tekst")).get("Gegeten", "")) for g in opslag.lijsten["gerechten"]]
    for naam, dag in paren:
        k = naam.lower().strip()
        if dag and dag <= nu and dag > uit.get(k, ""):
            uit[k] = dag
    return uit


@_ws(
    "gerecht_info",
    {
        probatio.Required("uid"): str,
        probatio.Optional("sterren"): probatio.All(probatio.Coerce(int), probatio.Range(min=0, max=5)),
        probatio.Optional("foto"): probatio.Any(None, probatio.Match(FOTO)),
    },
)
async def gerecht_info(hass: HomeAssistant, msg: dict[str, Any]) -> None:
    """Zet sterren of een foto bij een gerecht."""
    opslag = _entry(hass).runtime_data.opslag
    for g in opslag.lijsten["gerechten"]:
        if g["uid"] == msg["uid"]:
            velden = {"Sterren": str(msg["sterren"]) if msg["sterren"] else None} if "sterren" in msg else {}
            if "foto" in msg:
                velden["Foto"] = msg["foto"]
            g["tekst"] = zet_info(g.get("tekst"), **velden)
            opslag.bewaar()
            opslag.meld("gerechten")
            return
    raise HomeAssistantError("Dit gerecht bestaat niet meer")


@_ws("herhaal_nu", {})
async def ws_herhaal(hass: HomeAssistant, msg: dict[str, Any]) -> list[str]:
    """Zet terugkerende boodschappen die vandaag aan de beurt zijn meteen op de lijst."""
    return await herhaal_nu(hass)


@_ws("kopieen", {}, beheerder=True)
async def kopieen(hass: HomeAssistant, msg: dict[str, Any]) -> list[dict[str, Any]]:
    """Welke reservekopieën er zijn."""
    return await kopie.overzicht(hass)


@_ws("kopie_maken", {}, beheerder=True)
async def kopie_maken(hass: HomeAssistant, msg: dict[str, Any]) -> list[dict[str, Any]]:
    """Maak er nu een."""
    await kopie.maak(hass, _entry(hass).runtime_data.opslag)
    return await kopie.overzicht(hass)


@_ws(
    "kopie_terug",
    {probatio.Required("naam"): str, probatio.Required("wijze"): probatio.In(["alles", "aanvullen"])},
    beheerder=True,
)
async def kopie_terug(hass: HomeAssistant, msg: dict[str, Any]) -> dict[str, int]:
    """Zet een bewaarde kopie terug."""
    data = await kopie.lees(hass, msg["naam"])
    return await kopie.zet_terug(hass, _entry(hass).runtime_data.opslag, data, msg["wijze"] == "alles")


@callback
def registreer_api(hass: HomeAssistant) -> None:
    """Meld alle opdrachten aan."""
    for opdracht in (
        recept_van_link, laatst_gegeten, gerecht_info, ws_herhaal, kopieen, kopie_maken, kopie_terug,
    ):  # fmt: skip
        websocket_api.async_register_command(hass, opdracht)
