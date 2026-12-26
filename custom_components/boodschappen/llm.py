"""Hulpmiddelen voor een AI-assistent (bijvoorbeeld Claude) die Assist gebruikt."""

from typing import Any

import probatio

from homeassistant.components.llm import LLMTools
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.llm import (
    LLM_API_ASSIST,
    LLMContext,
    Tool,
    ToolAnnotations,
    ToolInput,
    ToolResult,
)

from . import geladen
from .acties import gerecht_op_lijst, maak_gerecht, start_timer
from .const import DOMAIN


class _Hulpmiddel(Tool):
    """Basis: voert de actie uit en geeft een begrijpelijke fout terug."""

    integration = DOMAIN
    annotations = ToolAnnotations(destructive=False, open_world=False)

    async def async_call(self, hass: HomeAssistant, tool_input: ToolInput, llm_context: LLMContext) -> ToolResult:
        try:
            return ToolResult(data=await self.doe(hass, **self.parameters(tool_input.tool_args)))
        except HomeAssistantError as fout:
            return ToolResult(data={"fout": str(fout)}, error=True)

    async def doe(self, hass: HomeAssistant, **data: Any) -> dict[str, Any]:
        raise NotImplementedError


class GerechtTool(_Hulpmiddel):
    """Gerecht op de boodschappenlijst."""

    name = f"{DOMAIN}__gerecht_op_lijst"
    title = "Gerecht op boodschappenlijst"
    description = (
        "Zet alle ingrediënten van een gerecht uit de lijst Gerechten op de boodschappenlijst, omgerekend naar het "
        "aantal personen. Telt op bij wat er al staat en slaat de vaste voorraad over."
    )
    parameters = probatio.Schema(
        {
            probatio.Required("gerecht", description="Naam uit de lijst Gerechten"): cv.string,
            probatio.Optional("personen", description="Leeg laten voor het aantal uit het recept"): probatio.All(
                probatio.Coerce(int), probatio.Range(min=1, max=50)
            ),
        }
    )

    async def doe(self, hass: HomeAssistant, **data: Any) -> dict[str, Any]:
        return await gerecht_op_lijst(hass, **data)


class NieuwGerechtTool(_Hulpmiddel):
    """Nieuw gerecht opslaan, bijvoorbeeld uit een geplakt recept."""

    name = f"{DOMAIN}__gerecht_toevoegen"
    title = "Gerecht toevoegen"
    description = (
        "Slaat een nieuw gerecht op in de lijst Gerechten. Gebruik dit als iemand een recept plakt of vraagt om een "
        "gerecht te maken of te bewaren. Neem het recept volledig over en verzin geen ingrediënten. Gebruik altijd dit "
        "hulpmiddel en niet het toevoegen aan een takenlijst. Noem daarna kort wat er niet in het recept stond en wat "
        "je zelf hebt ingevuld, zoals het aantal personen."
    )
    parameters = probatio.Schema(
        {
            probatio.Required("naam", description="Korte naam van het gerecht"): cv.string,
            probatio.Required(
                "personen", description="Aantal personen uit het recept. Staat het er niet in, schat het dan"
            ): probatio.All(probatio.Coerce(int), probatio.Range(min=1, max=50)),
            probatio.Required(
                "ingredienten",
                description=(
                    "Eén product per regel, hoeveelheid voorop, bijvoorbeeld '500 g rundergehakt', '2 uien', "
                    "'3 tenen knoflook', '2 el olijfolie', '1 blik tomatenblokjes' of alleen 'geraspte kaas'. Gebruik "
                    "Nederlandse productnamen zoals in de supermarkt, groente en fruit in het meervoud: uien, tomaten, "
                    "eieren, limoenen. Schrijf 0,5 in plaats van 1/2, neem bij 250-300 g het hoogste getal en reken cups en ounces om. Tel hetzelfde product "
                    "bij elkaar op. Laat merknamen, uitleg tussen haakjes, water, zout en peper weg."
                ),
            ): [cv.string],
            probatio.Optional(
                "bereiding",
                description=(
                    "De stappen op volgorde, in het Nederlands, zonder nummers. Noem hoeveelheden als een product in "
                    "meerdere onderdelen wordt gebruikt. Zout en peper horen hier wel in."
                ),
            ): [cv.string],
            probatio.Optional(
                "timers", description="Alleen voor tijden die in het recept staan, bijvoorbeeld Pasta koken, 10"
            ): [
                {
                    probatio.Required("naam"): cv.string,
                    probatio.Required("minuten"): probatio.All(
                        probatio.Coerce(float), probatio.Range(min=0.1, max=1440)
                    ),
                }
            ],
        }
    )

    async def doe(self, hass: HomeAssistant, **data: Any) -> dict[str, Any]:
        return await maak_gerecht(hass, **data)


class TimerTool(_Hulpmiddel):
    """Kooktimer starten."""

    name = f"{DOMAIN}__kooktimer_starten"
    title = "Kooktimer starten"
    description = "Start een kooktimer met een naam, bijvoorbeeld Pasta koken. Er kunnen er vijf tegelijk lopen."
    parameters = probatio.Schema(
        {
            probatio.Required("naam", description="Waar de timer voor is"): cv.string,
            probatio.Required("minuten"): probatio.All(probatio.Coerce(float), probatio.Range(min=0.1, max=1440)),
        }
    )

    async def doe(self, hass: HomeAssistant, **data: Any) -> dict[str, Any]:
        return start_timer(hass, **data)


@callback
def async_get_tools(hass: HomeAssistant, llm_context: LLMContext, api_id: str) -> LLMTools | None:
    """Geef de hulpmiddelen als de integratie draait."""
    if api_id != LLM_API_ASSIST or not geladen(hass):
        return None
    return LLMTools(tools=[GerechtTool(), NieuwGerechtTool(), TimerTool()])
