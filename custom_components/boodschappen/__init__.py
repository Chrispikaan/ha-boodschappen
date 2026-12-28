"""Boodschappen: boodschappenlijst, recepten, weekmenu, bakjes en kooktimers."""

import asyncio
from dataclasses import dataclass, field
import hashlib
from pathlib import Path
from typing import Any

import probatio

from homeassistant.components import panel_custom, websocket_api
from homeassistant.components.frontend import (
    add_extra_js_url,
    async_remove_panel,
    remove_extra_js_url,
)
from homeassistant.components.homeassistant.exposed_entities import async_expose_entity
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.helpers.typing import ConfigType

from .acties import registreer_acties
from .api import registreer_api
from .const import (
    AANTAL_TIMERS,
    CONF_BAKJES,
    CONF_LIJST,
    CONF_PERSONEN,
    CONF_TELEFOONS,
    CONF_ZIJBALK,
    CONF_ZINNEN,
    DOMAIN,
    LIJSTEN,
    PLATFORMS,
    STANDAARD_BAKJES,
)
from .fotos import FotoTonen, FotoUpload
from .kopie import KopieBestand
from .meldingen import start as start_meldingen
from .opslag import Opslag
from .productnamen import Productnamen
from .timers import Kooktimers
from .uitwisselen import GerechtDownload, GerechtImport
from .winkel import volg_telefoons
from .zinnen import registreer_zinnen

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

URL = f"/{DOMAIN}_bestanden"
MAP = Path(__file__).parent / "frontend"
KAART = ("producten.js", "kaart.js", "deel2.js", "deel3.js", "kaartjes.js")


@dataclass
class Gegevens:
    """Wat er tijdens het draaien nodig is."""

    opslag: Opslag
    timers: Kooktimers
    ids: dict[str, str]
    producten: Productnamen
    slot: asyncio.Lock = field(default_factory=asyncio.Lock)  # één wijziging van de lijst tegelijk


type BoodschappenConfigEntry = ConfigEntry[Gegevens]


def _versie() -> str:
    """Verandert mee met de bestanden, zodat telefoons na een update de nieuwe kaart laden."""
    som = hashlib.sha256()
    for pad in sorted(MAP.glob("*.js")):
        som.update(pad.read_bytes())
    return som.hexdigest()[:10]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Zet klaar wat één keer nodig is."""
    await hass.http.async_register_static_paths([StaticPathConfig(URL, str(MAP), True)])
    websocket_api.async_register_command(hass, ws_info)
    registreer_acties(hass)
    registreer_api(hass)
    for scherm in (FotoUpload, FotoTonen, KopieBestand, GerechtDownload, GerechtImport):
        hass.http.register_view(scherm)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: BoodschappenConfigEntry) -> bool:
    """Start de integratie."""
    opslag = Opslag(hass)
    await opslag.laden()
    timers = Kooktimers(hass, opslag)
    entry.runtime_data = Gegevens(
        opslag, timers, {}, await hass.async_add_executor_job(Productnamen, MAP / "producten.js")
    )

    register = er.async_get(hass)
    if entry.options.get(CONF_LIJST) and (
        oud := register.async_get_entity_id("todo", DOMAIN, "lijst")
    ):
        register.async_remove(oud)  # er is nu een andere boodschappenlijst gekozen

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.runtime_data.ids.update(_zoek_ids(hass, entry))

    # Eén keer delen met Assist, ook als Home Assistant nieuwe entiteiten niet vanzelf deelt.
    # Daarna geldt wat de gebruiker zelf instelt.
    ids = entry.runtime_data.ids
    delen = {k: ids[k] for k in ("gerechten", "bakjes", "kalender")}
    if not entry.options.get(CONF_LIJST):
        delen["lijst"] = ids["lijst"]
    if nieuw := delen.keys() - set(opslag.gedeeld):
        for sleutel in nieuw:
            async_expose_entity(hass, "conversation", delen[sleutel], True)
        opslag.gedeeld = sorted({*opslag.gedeeld, *nieuw})
        opslag.bewaar()

    entry.async_on_unload(start_meldingen(hass, entry))
    timers.hervat()
    entry.async_on_unload(timers.stop_wekkers)

    versie = await hass.async_add_executor_job(_versie)
    for bestand in KAART:
        url = f"{URL}/{bestand}?v={versie}"
        add_extra_js_url(hass, url)
        entry.async_on_unload(lambda url=url: remove_extra_js_url(hass, url))
    if entry.options.get(CONF_ZIJBALK, True):
        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=DOMAIN,
            webcomponent_name="boodschappen-paneel",
            sidebar_title="Boodschappen",
            sidebar_icon="mdi:cart-outline",
            module_url=f"{URL}/paneel.js?v={versie}",
            handle_safe_area=True,
        )
        entry.async_on_unload(lambda: async_remove_panel(hass, DOMAIN, warn_if_unknown=False))

    if entry.options.get(CONF_ZINNEN, True):
        entry.async_on_unload(registreer_zinnen(hass))
    if telefoons := entry.options.get(CONF_TELEFOONS):
        entry.async_on_unload(volg_telefoons(hass, telefoons))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: BoodschappenConfigEntry) -> bool:
    """Stop de integratie."""
    if klaar := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        await entry.runtime_data.opslag.bewaar_nu()
    return klaar


@callback
def _zoek_ids(hass: HomeAssistant, entry: BoodschappenConfigEntry) -> dict[str, str]:
    """Zoek de entiteiten op, ook als de gebruiker ze een andere entiteit-ID heeft gegeven."""
    register = er.async_get(hass)
    ids = {k: register.async_get_entity_id("todo", DOMAIN, k) or LIJSTEN[k][1] for k in LIJSTEN}
    if gekozen := entry.options.get(CONF_LIJST):
        ids["lijst"] = er.async_resolve_entity_id(register, gekozen) or gekozen
    ids["kalender"] = (
        register.async_get_entity_id("calendar", DOMAIN, "weekmenu") or "calendar.boodschappen_weekmenu"
    )
    for nr in range(1, AANTAL_TIMERS + 1):
        ids[f"timer_{nr}"] = (
            register.async_get_entity_id("sensor", DOMAIN, f"kooktimer_{nr}")
            or f"sensor.boodschappen_kooktimer_{nr}"
        )
    return ids


@callback
def geladen(hass: HomeAssistant) -> BoodschappenConfigEntry | None:
    """De actieve instelling, met actuele entiteit-ID's."""
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        entry.runtime_data.ids.update(_zoek_ids(hass, entry))
        return entry
    return None


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/info"})
@callback
def ws_info(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Vertel de kaart welke entiteiten en instellingen er zijn."""
    if not (entry := geladen(hass)):
        connection.send_error(msg["id"], "not_loaded", "Boodschappen is niet ingesteld")
        return
    ids = entry.runtime_data.ids
    connection.send_result(
        msg["id"],
        {
            **{k: ids[k] for k in (*LIJSTEN, "kalender")},
            "timers": [ids[f"timer_{nr}"] for nr in range(1, AANTAL_TIMERS + 1)],
            "aantal_bakjes": int(entry.options.get(CONF_BAKJES, STANDAARD_BAKJES)),
            "personen": int(entry.options.get(CONF_PERSONEN) or 0),
            "pagina": f"/{DOMAIN}" if entry.options.get(CONF_ZIJBALK, True) else None,
        },
    )
