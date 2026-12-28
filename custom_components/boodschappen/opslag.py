"""Opslag van lijsten, weekmenu en kooktimers in één bestand (.storage/boodschappen.data)."""

from collections.abc import Callable
from typing import Any
from uuid import uuid4

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN, LIJSTEN
from .voorbeeld import NAAM, TEKST


class Opslag:
    """Houdt alle gegevens in het geheugen en schrijft wijzigingen weg."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.data")
        self.lijsten: dict[str, list[dict[str, Any]]] = {}
        self.weekmenu: list[dict[str, Any]] = []
        self.timers: list[dict[str, Any]] = []
        self.gedeeld: list[str] = []  # wat al één keer met Assist is gedeeld
        self.gemeld: list[str] = []  # bakjes waarvoor al een melding is gestuurd
        self.melders: dict[str, Callable[[], None]] = {}  # entiteiten die een wijziging van buitenaf moeten tonen

    async def laden(self) -> None:
        bewaard = await self._store.async_load()
        data = bewaard or {}
        self.lijsten = {k: data.get("lijsten", {}).get(k, []) for k in LIJSTEN}
        self.weekmenu = data.get("weekmenu", [])
        self.timers = data.get("timers", [])
        self.gemeld = data.get("gemeld", [])
        gedeeld = data.get("gedeeld") or []
        self.gedeeld = ["kalender"] if gedeeld is True else gedeeld  # tot en met 1.0.4 alleen het weekmenu
        if bewaard is None:  # eerste installatie; wie het voorbeeld verwijdert, krijgt het niet terug
            self.lijsten["gerechten"].append({"uid": uuid4().hex, "naam": NAAM, "af": False, "tekst": TEKST, "due": None})
            await self.bewaar_nu()

    def _data(self) -> dict[str, Any]:
        return {
            "lijsten": self.lijsten,
            "weekmenu": self.weekmenu,
            "timers": self.timers,
            "gedeeld": self.gedeeld,
            "gemeld": self.gemeld,
        }

    def bewaar(self) -> None:
        """Schrijf binnen een seconde weg; snel achter elkaar wijzigen geeft één keer schrijven."""
        self._store.async_delay_save(self._data, 1)

    def meld(self, sleutel: str | None = None) -> None:
        """Laat één entiteit of alle entiteiten de nieuwe gegevens tonen."""
        for k, melder in list(self.melders.items()):
            if sleutel in (None, k):
                melder()

    async def bewaar_nu(self) -> None:
        await self._store.async_save(self._data())
