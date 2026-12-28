"""Vaste waarden voor Boodschappen."""

from homeassistant.const import Platform

DOMAIN = "boodschappen"
PLATFORMS = [Platform.CALENDAR, Platform.SENSOR, Platform.TODO]

CONF_LIJST = "lijst"
CONF_BAKJES = "aantal_bakjes"
CONF_TELEFOONS = "telefoons"
CONF_ZINNEN = "zinnen"
CONF_ZIJBALK = "zijbalk"
CONF_PERSONEN = "personen"
CONF_MELD_OP = "meld_op"
CONF_MELDINGEN = "meldingen"
CONF_MELDTIJD = "meldtijd"
CONF_KOPIE = "kopie"

MELDINGEN = ["kooktimer", "bakjes", "ontdooien", "herhaal"]
STANDAARD_MELDTIJD = "18:00:00"

STANDAARD_BAKJES = 15
AANTAL_TIMERS = 5
WINKEL_ZONE = "winkel"  # zones waarvan de naam hiermee begint, tellen als winkel
WINKEL_WACHT = 60  # seconden in de zone voordat de melding komt

# sleutel: (naam, entity_id, icoon, verborgen)
LIJSTEN = {
    "lijst": ("Boodschappenlijst", "todo.boodschappen_lijst", "mdi:cart-outline", False),
    "gerechten": ("Gerechten", "todo.boodschappen_gerechten", "mdi:silverware-fork-knife", False),
    "bakjes": ("Bakjes", "todo.boodschappen_bakjes", "mdi:food-takeout-box-outline", False),
    "instellingen": ("Boodschappen instellingen", "todo.boodschappen_instellingen", "mdi:cog-outline", True),
}
