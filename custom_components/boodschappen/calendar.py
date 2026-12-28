"""Weekmenu: een agenda met wat er per dag gegeten wordt."""

import datetime as dt
from typing import Any
from uuid import uuid4

from homeassistant.components.calendar import (
    CalendarEntity,
    CalendarEntityFeature,
    CalendarEvent,
)
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from . import BoodschappenConfigEntry
from .opslag import Opslag


async def async_setup_entry(
    hass: HomeAssistant,
    entry: BoodschappenConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Maak het weekmenu."""
    async_add_entities([Weekmenu(entry.runtime_data.opslag)])


def _lees(waarde: str) -> dt.date | dt.datetime:
    return dt.datetime.fromisoformat(waarde) if "T" in waarde else dt.date.fromisoformat(waarde)


def _moment(waarde: dt.date | dt.datetime) -> dt.datetime:
    """Maak van een dag of tijdstip een vergelijkbaar tijdstip."""
    if isinstance(waarde, dt.datetime):
        return dt_util.as_local(waarde)
    return dt_util.start_of_local_day(waarde)


class Weekmenu(CalendarEntity):
    """Agenda in de eigen opslag. Herhalende afspraken worden niet ondersteund."""

    _attr_name = "Weekmenu"
    _attr_unique_id = "weekmenu"
    _attr_icon = "mdi:calendar-week"
    _attr_supported_features = (
        CalendarEntityFeature.CREATE_EVENT
        | CalendarEntityFeature.DELETE_EVENT
        | CalendarEntityFeature.UPDATE_EVENT
    )

    def __init__(self, opslag: Opslag) -> None:
        self._opslag = opslag
        self.entity_id = "calendar.boodschappen_weekmenu"

    async def async_added_to_hass(self) -> None:
        """Volg wijzigingen die niet via deze entiteit lopen."""
        self._opslag.melders["weekmenu"] = self._toon
        self.async_on_remove(lambda: self._opslag.melders.pop("weekmenu", None) and None)

    def _toon(self) -> None:
        self.async_write_ha_state()
        self.async_update_event_listeners()

    def _events(self) -> list[CalendarEvent]:
        return sorted(
            (
                CalendarEvent(
                    uid=r["uid"],
                    summary=r["naam"],
                    start=_lees(r["start"]),
                    end=_lees(r["eind"]),
                    description=r.get("tekst"),
                    location=r.get("plaats"),
                )
                for r in self._opslag.weekmenu
            ),
            key=lambda e: _moment(e.start),
        )

    @property
    def event(self) -> CalendarEvent | None:
        """Wat er nu of als eerstvolgende op het menu staat."""
        nu = dt_util.now()
        return next((e for e in self._events() if _moment(e.end) > nu), None)

    async def async_get_events(
        self, hass: HomeAssistant, start_date: dt.datetime, end_date: dt.datetime
    ) -> list[CalendarEvent]:
        """Alles wat in de periode valt."""
        return [
            e
            for e in self._events()
            if _moment(e.start) < end_date and _moment(e.end) > start_date
        ]

    @staticmethod
    def _rij(event: dict[str, Any], uid: str) -> dict[str, Any]:
        if event.get("rrule"):
            raise HomeAssistantError("Het weekmenu ondersteunt geen herhalende afspraken")
        return {
            "uid": uid,
            "naam": event.get("summary") or "",
            "start": event["dtstart"].isoformat(),
            "eind": event["dtend"].isoformat(),
            "tekst": event.get("description"),
            "plaats": event.get("location"),
        }

    def _klaar(self) -> None:
        self._opslag.bewaar()
        self.async_write_ha_state()

    def _plek(self, uid: str) -> int:
        for i, r in enumerate(self._opslag.weekmenu):
            if r["uid"] == uid:
                return i
        raise HomeAssistantError("Dit staat niet meer in het weekmenu")

    async def async_create_event(self, **kwargs: Any) -> None:
        """Zet iets op het menu."""
        self._opslag.weekmenu.append(self._rij(kwargs, uuid4().hex))
        self._klaar()

    async def async_update_event(
        self,
        uid: str,
        event: dict[str, Any],
        recurrence_id: str | None = None,
        recurrence_range: str | None = None,
    ) -> None:
        """Wijzig iets op het menu."""
        self._opslag.weekmenu[self._plek(uid)] = self._rij(event, uid)
        self._klaar()

    async def async_delete_event(
        self,
        uid: str,
        recurrence_id: str | None = None,
        recurrence_range: str | None = None,
    ) -> None:
        """Haal iets van het menu."""
        del self._opslag.weekmenu[self._plek(uid)]
        self._klaar()
