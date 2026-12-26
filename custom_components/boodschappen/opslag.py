"""Opslag van lijsten, weekmenu en kooktimers in één bestand (.storage/boodschappen.data)."""

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN, LIJSTEN


class Opslag:
    """Houdt alle gegevens in het geheugen en schrijft wijzigingen weg."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.data")
        self.lijsten: dict[str, list[dict[str, Any]]] = {}
        self.weekmenu: list[dict[str, Any]] = []
        self.timers: list[dict[str, Any]] = []
        self.gedeeld: list[str] = []  # wat al één keer met Assist is gedeeld

    async def laden(self) -> None:
        data = await self._store.async_load() or {}
        self.lijsten = {k: data.get("lijsten", {}).get(k, []) for k in LIJSTEN}
        self.weekmenu = data.get("weekmenu", [])
        self.timers = data.get("timers", [])
        gedeeld = data.get("gedeeld") or []
        self.gedeeld = ["kalender"] if gedeeld is True else gedeeld  # tot en met 1.0.4 alleen het weekmenu

    def _data(self) -> dict[str, Any]:
        return {
            "lijsten": self.lijsten,
            "weekmenu": self.weekmenu,
            "timers": self.timers,
            "gedeeld": self.gedeeld,
        }

    def bewaar(self) -> None:
        """Schrijf binnen een seconde weg; snel achter elkaar wijzigen geeft één keer schrijven."""
        self._store.async_delay_save(self._data, 1)

    async def bewaar_nu(self) -> None:
        await self._store.async_save(self._data())
