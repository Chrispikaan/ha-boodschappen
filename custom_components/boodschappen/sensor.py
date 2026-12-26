"""Sensoren met de stand van de kooktimers."""

from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import BoodschappenConfigEntry
from .const import AANTAL_TIMERS
from .timers import KLAAR, LOOPT, PAUZE, VRIJ, Kooktimers


async def async_setup_entry(
    hass: HomeAssistant,
    entry: BoodschappenConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Maak een sensor per timer."""
    async_add_entities(KooktimerSensor(entry.runtime_data.timers, nr) for nr in range(1, AANTAL_TIMERS + 1))


class KooktimerSensor(SensorEntity):
    """Stand van één kooktimer."""

    _attr_should_poll = False
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = [VRIJ, LOOPT, PAUZE, KLAAR]
    _attr_translation_key = "kooktimer"
    _attr_icon = "mdi:pot-steam"

    def __init__(self, timers: Kooktimers, nr: int) -> None:
        self._timers = timers
        self._nr = nr
        self._attr_name = f"Kooktimer {nr}"
        self._attr_unique_id = f"kooktimer_{nr}"
        self.entity_id = f"sensor.boodschappen_kooktimer_{nr}"

    async def async_added_to_hass(self) -> None:
        """Volg de timer."""
        self.async_on_remove(self._timers.luister(self._nr, self.async_write_ha_state))

    @property
    def native_value(self) -> str:
        """De stand."""
        return self._timers.lees(self._nr)["stand"]

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Naam, duur en eindtijd of resterende seconden."""
        t = self._timers.lees(self._nr)
        return {k: t[k] for k in ("naam", "duur", "eind", "rest") if k in t}
