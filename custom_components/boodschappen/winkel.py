"""Stuur de boodschappenlijst naar een telefoon die bij de winkel aankomt."""

import datetime as dt

from homeassistant.core import (
    CALLBACK_TYPE,
    Event,
    EventStateChangedData,
    HomeAssistant,
    callback,
)
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later, async_track_state_change_event

from .acties import lees_lijst
from .const import WINKEL_WACHT, WINKEL_ZONE
from .meldingen import pagina, stuur


def _is_winkel(stand: str) -> bool:
    return stand.lower().startswith(WINKEL_ZONE)


@callback
def volg_telefoons(hass: HomeAssistant, telefoons: list[str]) -> CALLBACK_TYPE:
    """Volg de locatie van de gekozen telefoons."""
    register = er.async_get(hass)
    trackers = {
        e.entity_id: apparaat
        for apparaat in telefoons
        for e in er.async_entries_for_device(register, apparaat)
        if e.domain == "device_tracker"
    }
    wachten: dict[str, CALLBACK_TYPE] = {}

    @callback
    def _verplaatst(event: Event[EventStateChangedData]) -> None:
        entity_id, nieuw, oud = event.data["entity_id"], event.data["new_state"], event.data["old_state"]
        if nieuw and oud and nieuw.state == oud.state:
            return
        if stop := wachten.pop(entity_id, None):
            stop()
        if not nieuw or not oud or not _is_winkel(nieuw.state):
            return

        async def _er_nog(_nu: dt.datetime) -> None:
            wachten.pop(entity_id, None)
            await _meld(hass, trackers[entity_id])

        wachten[entity_id] = async_call_later(hass, WINKEL_WACHT, _er_nog)

    stop_volgen = async_track_state_change_event(hass, list(trackers), _verplaatst)

    @callback
    def _stop() -> None:
        stop_volgen()
        while wachten:
            wachten.popitem()[1]()

    return _stop


async def _meld(hass: HomeAssistant, apparaat: str) -> None:
    """Stuur de lijst als er iets op staat."""
    from . import geladen  # noqa: PLC0415

    if not (entry := geladen(hass)):
        return
    items = [i["summary"] for i in await lees_lijst(hass, entry.runtime_data.ids["lijst"])]
    if not items:
        return
    tekst = ", ".join(items)
    url = pagina(entry)
    await stuur(
        hass,
        apparaat,
        {
            "title": f"Je hebt nog boodschappen ({len(items)})",
            "message": tekst if len(tekst) <= 250 else tekst[:247] + "...",
            "data": {"group": "boodschappen", "url": url, "clickAction": url},
        },
    )
