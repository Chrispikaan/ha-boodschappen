"""Instellen via Apparaten & diensten."""

from typing import Any

import probatio

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er, selector

from .const import (
    CONF_BAKJES,
    CONF_KOPIE,
    CONF_LIJST,
    CONF_MELD_OP,
    CONF_MELDINGEN,
    CONF_MELDTIJD,
    CONF_PERSONEN,
    CONF_TELEFOONS,
    CONF_ZIJBALK,
    CONF_ZINNEN,
    DOMAIN,
    MELDINGEN,
    STANDAARD_BAKJES,
    STANDAARD_MELDTIJD,
)

SCHEMA = probatio.Schema(
    {
        probatio.Optional(CONF_LIJST): selector.EntitySelector(selector.EntitySelectorConfig(domain="todo")),
        probatio.Required(CONF_BAKJES, default=STANDAARD_BAKJES): probatio.All(
            selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=60, step=1, mode=selector.NumberSelectorMode.BOX)
            ),
            probatio.Coerce(int),
        ),
        probatio.Required(CONF_PERSONEN, default=0): probatio.All(
            selector.NumberSelector(
                selector.NumberSelectorConfig(min=0, max=20, step=1, mode=selector.NumberSelectorMode.BOX)
            ),
            probatio.Coerce(int),
        ),
        probatio.Optional(CONF_MELD_OP): selector.DeviceSelector(
            selector.DeviceSelectorConfig(filter={"integration": "mobile_app"}, multiple=True)
        ),
        probatio.Required(CONF_MELDINGEN, default=MELDINGEN): selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=MELDINGEN,
                multiple=True,
                mode=selector.SelectSelectorMode.LIST,
                translation_key="meldingen",
            )
        ),
        probatio.Required(CONF_MELDTIJD, default=STANDAARD_MELDTIJD): selector.TimeSelector(),
        probatio.Optional(CONF_TELEFOONS): selector.DeviceSelector(
            selector.DeviceSelectorConfig(filter={"integration": "mobile_app"}, multiple=True)
        ),
        probatio.Required(CONF_ZINNEN, default=True): selector.BooleanSelector(),
        probatio.Required(CONF_ZIJBALK, default=True): selector.BooleanSelector(),
        probatio.Required(CONF_KOPIE, default=True): selector.BooleanSelector(),
    }
)


class BoodschappenConfigFlow(ConfigFlow, domain=DOMAIN):
    """Eerste keer instellen."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlowWithReload:
        """Later wijzigen."""
        return BoodschappenOptionsFlow()

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Toon het formulier."""
        if user_input is not None:
            return self.async_create_entry(title="Boodschappen", data={}, options=user_input)
        # Stel de boodschappenlijst voor die Home Assistant zelf al heeft
        bestaand = next(
            (e.entity_id for e in er.async_get(self.hass).entities.values() if e.platform == "shopping_list"), None
        )
        return self.async_show_form(
            step_id="user", data_schema=self.add_suggested_values_to_schema(SCHEMA, {CONF_LIJST: bestaand})
        )


class BoodschappenOptionsFlow(OptionsFlowWithReload):
    """Instellingen wijzigen."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Toon hetzelfde formulier met de huidige waarden."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(SCHEMA, self.config_entry.options),
        )
