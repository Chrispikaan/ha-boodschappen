"""Takenlijsten: boodschappenlijst, gerechten, bakjes en (verborgen) instellingen."""

import datetime as dt
from typing import Any
from uuid import uuid4

from homeassistant.components.todo import (
    TodoItem,
    TodoItemStatus,
    TodoListEntity,
    TodoListEntityFeature,
)
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import BoodschappenConfigEntry
from .const import CONF_LIJST, LIJSTEN
from .opslag import Opslag


async def async_setup_entry(
    hass: HomeAssistant,
    entry: BoodschappenConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Maak de lijsten. De eigen boodschappenlijst alleen als er geen bestaande is gekozen."""
    async_add_entities(
        BoodschappenLijst(entry.runtime_data.opslag, sleutel)
        for sleutel in LIJSTEN
        if sleutel != "lijst" or not entry.options.get(CONF_LIJST)
    )


def _due(waarde: str | None) -> dt.date | dt.datetime | None:
    if not waarde:
        return None
    return dt.datetime.fromisoformat(waarde) if "T" in waarde else dt.date.fromisoformat(waarde)


class BoodschappenLijst(TodoListEntity):
    """Een lijst in de eigen opslag."""

    _attr_should_poll = False
    _attr_supported_features = (
        TodoListEntityFeature.CREATE_TODO_ITEM
        | TodoListEntityFeature.DELETE_TODO_ITEM
        | TodoListEntityFeature.UPDATE_TODO_ITEM
        | TodoListEntityFeature.MOVE_TODO_ITEM
        | TodoListEntityFeature.SET_DUE_DATE_ON_ITEM
        | TodoListEntityFeature.SET_DUE_DATETIME_ON_ITEM
        | TodoListEntityFeature.SET_DESCRIPTION_ON_ITEM
    )

    def __init__(self, opslag: Opslag, sleutel: str) -> None:
        naam, entity_id, icoon, verborgen = LIJSTEN[sleutel]
        self._opslag = opslag
        self._rijen = opslag.lijsten[sleutel]
        self._attr_name = naam
        self._attr_unique_id = sleutel
        self._attr_icon = icoon
        self._attr_entity_registry_visible_default = not verborgen
        self.entity_id = entity_id
        self._sleutel = sleutel
        self._ververs()

    async def async_added_to_hass(self) -> None:
        """Volg wijzigingen die niet via deze entiteit lopen."""
        self._opslag.melders[self._sleutel] = self._toon
        self.async_on_remove(lambda: self._opslag.melders.pop(self._sleutel, None) and None)

    def _toon(self) -> None:
        self._ververs()
        self.async_write_ha_state()

    def _ververs(self) -> None:
        self._attr_todo_items = [
            TodoItem(
                uid=r["uid"],
                summary=r["naam"],
                status=TodoItemStatus.COMPLETED if r.get("af") else TodoItemStatus.NEEDS_ACTION,
                description=r.get("tekst"),
                due=_due(r.get("due")),
            )
            for r in self._rijen
        ]

    def _klaar(self) -> None:
        self._opslag.bewaar()
        self._toon()

    @staticmethod
    def _rij(item: TodoItem, uid: str) -> dict[str, Any]:
        return {
            "uid": uid,
            "naam": item.summary or "",
            "af": item.status == TodoItemStatus.COMPLETED,
            "tekst": item.description,
            "due": item.due.isoformat() if item.due else None,
        }

    def _plek(self, uid: str | None) -> int:
        for i, r in enumerate(self._rijen):
            if r["uid"] == uid:
                return i
        raise HomeAssistantError(f"Item {uid} staat niet meer op {self.name}")

    async def async_create_todo_item(self, item: TodoItem) -> None:
        """Voeg een regel toe."""
        self._rijen.append(self._rij(item, uuid4().hex))
        self._klaar()

    async def async_update_todo_item(self, item: TodoItem) -> None:
        """Wijzig een regel."""
        i = self._plek(item.uid)
        self._rijen[i] = self._rij(item, self._rijen[i]["uid"])
        self._klaar()

    async def async_delete_todo_items(self, uids: list[str]) -> None:
        """Verwijder regels."""
        self._rijen[:] = [r for r in self._rijen if r["uid"] not in uids]
        self._klaar()

    async def async_move_todo_item(self, uid: str, previous_uid: str | None = None) -> None:
        """Verplaats een regel."""
        if uid == previous_uid:
            return
        if previous_uid:
            self._plek(previous_uid)
        rij = self._rijen.pop(self._plek(uid))
        self._rijen.insert(self._plek(previous_uid) + 1 if previous_uid else 0, rij)
        self._klaar()
