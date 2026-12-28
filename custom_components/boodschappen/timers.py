"""Kooktimers: vijf plekken die een herstart van Home Assistant overleven."""

from collections.abc import Callable
import datetime as dt
from typing import Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.util import dt as dt_util

from .const import AANTAL_TIMERS, DOMAIN
from .opslag import Opslag

VRIJ, LOOPT, PAUZE, KLAAR = "idle", "active", "paused", "finished"
OPRUIMEN = dt.timedelta(minutes=15)


class Kooktimers:
    """Beheert de timers; de sensoren tonen alleen de stand."""

    def __init__(self, hass: HomeAssistant, opslag: Opslag) -> None:
        self._hass = hass
        self._opslag = opslag
        while len(opslag.timers) < AANTAL_TIMERS:
            opslag.timers.append({"stand": VRIJ})
        self._wekkers: dict[int, CALLBACK_TYPE] = {}
        self._luisteraars: dict[int, Callable[[], None]] = {}
        self.op_klaar: Callable[[int, str, dt.datetime], None] | None = None  # voor meldingen
        self.op_gezien: Callable[[int], None] | None = None

    def lees(self, nr: int) -> dict[str, Any]:
        return self._opslag.timers[nr - 1]

    def luister(self, nr: int, melden: Callable[[], None]) -> CALLBACK_TYPE:
        self._luisteraars[nr] = melden
        return lambda: self._luisteraars.pop(nr, None) and None

    @callback
    def hervat(self) -> None:
        """Zet na een herstart alle wekkers weer."""
        for nr in range(1, AANTAL_TIMERS + 1):
            self._plan(nr)

    @callback
    def stop_wekkers(self) -> None:
        while self._wekkers:
            self._wekkers.popitem()[1]()

    def _zet(self, nr: int, **stand: Any) -> None:
        self._opslag.timers[nr - 1] = stand
        self._opslag.bewaar()
        self._plan(nr)
        if melden := self._luisteraars.get(nr):
            melden()

    def _plan(self, nr: int) -> None:
        if wekker := self._wekkers.pop(nr, None):
            wekker()
        t = self.lees(nr)
        if t["stand"] == LOOPT:
            moment = dt.datetime.fromisoformat(t["eind"])
        elif t["stand"] == KLAAR:
            moment = dt.datetime.fromisoformat(t["eind"]) + OPRUIMEN
        else:
            return

        @callback
        def _af(_nu: dt.datetime) -> None:
            self._wekkers.pop(nr, None)
            if t["stand"] == KLAAR:
                self._zet(nr, stand=VRIJ)
                return
            self._zet(nr, stand=KLAAR, naam=t["naam"], duur=t["duur"], eind=t["eind"])
            self._hass.bus.async_fire(f"{DOMAIN}_kooktimer_klaar", {"naam": t["naam"], "nummer": nr})
            if self.op_klaar:
                self.op_klaar(nr, t["naam"], dt.datetime.fromisoformat(t["eind"]))

        self._wekkers[nr] = async_track_point_in_utc_time(self._hass, _af, moment)

    @callback
    def start(self, naam: str, minuten: float) -> int:
        """Start op de eerste vrije plek, of anders op een afgelopen timer."""
        seconden = round(minuten * 60)
        if seconden < 1:
            raise ServiceValidationError("Geef een aantal minuten op")
        for zoek in (VRIJ, KLAAR):
            for nr in range(1, AANTAL_TIMERS + 1):
                if self.lees(nr)["stand"] == zoek:
                    eind = dt_util.utcnow() + dt.timedelta(seconds=seconden)
                    self._zet(nr, stand=LOOPT, naam=naam.strip()[:100] or "Timer", duur=seconden, eind=eind.isoformat())
                    return nr
        raise ServiceValidationError("Alle vijf de kooktimers lopen al")

    @callback
    def pauze(self, nr: int) -> None:
        """Pauzeer, of ga verder als de timer al op pauze staat."""
        t = self.lees(nr)
        if t["stand"] == LOOPT:
            rest = (dt.datetime.fromisoformat(t["eind"]) - dt_util.utcnow()).total_seconds()
            self._zet(nr, stand=PAUZE, naam=t["naam"], duur=t["duur"], rest=max(1, round(rest)))
        elif t["stand"] == PAUZE:
            eind = dt_util.utcnow() + dt.timedelta(seconds=t["rest"])
            self._zet(nr, stand=LOOPT, naam=t["naam"], duur=t["duur"], eind=eind.isoformat())

    @callback
    def stop(self, nr: int) -> None:
        """Stop een timer of bevestig een afgelopen timer."""
        if self.lees(nr)["stand"] == KLAAR and self.op_gezien:
            self.op_gezien(nr)
        self._zet(nr, stand=VRIJ)
