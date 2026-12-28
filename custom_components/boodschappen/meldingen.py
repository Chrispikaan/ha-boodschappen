"""Meldingen op telefoons, en wat er elke dag vanzelf gebeurt."""

import datetime as dt
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.helpers.start import async_at_started
from homeassistant.util import dt as dt_util

from . import fotos, kopie
from .acties import herhaal_nu, lees_lijst
from .bakjes import lees_bakje, oudste_eerst, verdeel
from .const import (
    CONF_KOPIE,
    CONF_MELD_OP,
    CONF_MELDINGEN,
    CONF_MELDTIJD,
    CONF_ZIJBALK,
    DOMAIN,
    MELDINGEN,
    STANDAARD_MELDTIJD,
)

_LOGGER = logging.getLogger(__name__)
TE_LAAT = dt.timedelta(minutes=15)


def pagina(entry: ConfigEntry, tab: str = "") -> str:
    """Waar een tik op de melding naartoe gaat."""
    return f"/{DOMAIN}{tab}" if entry.options.get(CONF_ZIJBALK, True) else "/"


async def stuur(hass: HomeAssistant, apparaat: str, bericht: dict[str, Any]) -> None:
    """Stuur een melding naar de app van Home Assistant op één telefoon."""
    from homeassistant.components.mobile_app.util import (  # noqa: PLC0415
        get_notify_service,
        webhook_id_from_device_id,
    )

    webhook = webhook_id_from_device_id(hass, apparaat)
    dienst = get_notify_service(hass, webhook) if webhook else None
    if not dienst:
        naam = (d := dr.async_get(hass).async_get(apparaat)) and d.name
        _LOGGER.warning("Kan geen melding sturen naar %s: zet meldingen aan in de app", naam or apparaat)
        return
    try:
        await hass.services.async_call("notify", dienst, bericht)
    except HomeAssistantError as fout:
        _LOGGER.warning("Melding sturen is niet gelukt: %s", fout)


def _bericht(entry: ConfigEntry, titel: str, tekst: str, tab: str, **data: Any) -> dict[str, Any]:
    url = pagina(entry, tab)
    return {
        "title": titel,
        "message": tekst if len(tekst) <= 250 else tekst[:247] + "...",
        "data": {"group": DOMAIN, "url": url, "clickAction": url, **data},
    }


def _en(delen: list[str]) -> str:
    return ", ".join(delen[:-1]) + " en " + delen[-1] if len(delen) > 1 else delen[0]


@callback
def start(hass: HomeAssistant, entry: ConfigEntry) -> CALLBACK_TYPE:
    """Zet alles klaar en geef terug hoe het weer stopt."""
    telefoons: list[str] = entry.options.get(CONF_MELD_OP) or []
    soorten = set(entry.options.get(CONF_MELDINGEN, MELDINGEN)) if telefoons else set()
    gegevens = entry.runtime_data
    stoppen: list[CALLBACK_TYPE] = []

    async def _allen(bericht: dict[str, Any]) -> None:
        for apparaat in telefoons:
            await stuur(hass, apparaat, bericht)

    if "kooktimer" in soorten:

        @callback
        def _klaar(nr: int, naam: str, eind: dt.datetime) -> None:
            if dt_util.utcnow() - eind > TE_LAAT:
                return  # afgelopen terwijl Home Assistant uit stond
            bericht = _bericht(
                entry,
                "Kookwekker",
                f"{naam} is klaar",
                "",
                tag=f"{DOMAIN}_timer_{nr}",
                channel="Kookwekker",
                importance="high",
                ttl=0,
                priority="high",
                push={"interruption-level": "time-sensitive"},
            )
            hass.async_create_task(_allen(bericht))

        @callback
        def _weg(nr: int) -> None:
            hass.async_create_task(
                _allen({"message": "clear_notification", "data": {"tag": f"{DOMAIN}_timer_{nr}"}})
            )

        gegevens.timers.op_klaar = _klaar
        gegevens.timers.op_gezien = _weg

    async def _dagmelding(_nu: dt.datetime) -> None:
        vandaag = dt_util.now().date()
        bakjes = [b for i in await lees_lijst(hass, gegevens.ids["bakjes"]) if (b := lees_bakje(i))]
        gepland = verdeel(gegevens.opslag.weekmenu, bakjes, vandaag)
        morgen = vandaag + dt.timedelta(days=1)
        if "ontdooien" in soorten and (
            uit := [b for dag, b in gepland if dag == morgen and b.plek == "vriezer"]
        ):
            tekst = f"Morgen eet je {_en(list(dict.fromkeys(b.naam for b in uit)))}. Haal {_en([f'bakje {b.nr}' for b in uit])} uit de vriezer."
            await _allen(_bericht(entry, "Vergeet niet te ontdooien", tekst, "#planning", tag=f"{DOMAIN}_ontdooien"))
        if "bakjes" in soorten:
            opslag = gegevens.opslag
            straks = {b.uid for dag, b in gepland if dag <= morgen}
            nieuw = [
                b
                for b in oudste_eerst(bakjes)
                if b.tot and b.tot <= vandaag and b.uid not in opslag.gemeld and b.uid not in straks
            ]
            if nieuw:
                tekst = _en([f"{b.naam} (bakje {b.nr}, {b.plek})" for b in nieuw])
                await _allen(_bericht(entry, "Eerst opmaken", tekst, "#bakjes", tag=f"{DOMAIN}_bakjes"))
            gemeld = [b.uid for b in bakjes if b.uid in opslag.gemeld or b in nieuw]
            if gemeld != opslag.gemeld:  # elk bakje maar één keer
                opslag.gemeld = gemeld
                opslag.bewaar()

    if soorten & {"ontdooien", "bakjes"}:
        tijd = dt_util.parse_time(entry.options.get(CONF_MELDTIJD) or STANDAARD_MELDTIJD) or dt.time(18)
        stoppen.append(async_track_time_change(hass, _dagmelding, tijd.hour, tijd.minute, 0))

    async def _onderhoud(*_: Any) -> None:
        """Terugkerende boodschappen, reservekopie en ongebruikte foto's."""
        try:
            erbij = await herhaal_nu(hass)
            if erbij and "herhaal" in soorten:
                await _allen(_bericht(entry, "Op je boodschappenlijst gezet", _en(erbij), "#lijst", tag=f"{DOMAIN}_herhaal"))
        except HomeAssistantError as fout:
            _LOGGER.warning("Terugkerende boodschappen toevoegen is niet gelukt: %s", fout)
        try:
            if entry.options.get(CONF_KOPIE, True):
                await kopie.maak(hass, gegevens.opslag)
            await fotos.ruim_op(hass, gegevens.opslag)
        except OSError as fout:
            _LOGGER.warning("Reservekopie maken is niet gelukt: %s", fout)

    stoppen.append(async_track_time_change(hass, _onderhoud, 6, 0, 0))

    @callback
    def _gestart(_hass: HomeAssistant) -> None:
        stoppen.append(async_call_later(hass, 5, _onderhoud))  # dan is de integratie zelf ook klaar

    stoppen.append(async_at_started(hass, _gestart))

    @callback
    def _stop() -> None:
        gegevens.timers.op_klaar = gegevens.timers.op_gezien = None
        for stop in stoppen:
            stop()

    return _stop
