"""Eén gerecht als bestand, om op een andere server te importeren. De foto zit erin."""

import base64
import binascii
import json
from pathlib import Path
import re
from typing import Any
from urllib.parse import quote
from uuid import uuid4

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant

from . import fotos
from .const import DOMAIN
from .recepten import lees_info, lees_recept, zet_info

SOORT = f"{DOMAIN}-gerecht"
MAX_BYTES = 8_000_000
MAX_TEKST = 100_000


class GerechtFout(Exception):
    """Met een melding die de gebruiker kan lezen."""


def _foto(pad: Path) -> str | None:
    try:
        return base64.b64encode(pad.read_bytes()).decode()
    except OSError:
        return None


async def maak_bestand(hass: HomeAssistant, gerecht: dict[str, Any]) -> bytes:
    """Alles van het gerecht, behalve wanneer jij het hebt gegeten."""
    naam = lees_info(gerecht.get("tekst")).get("Foto", "")
    foto = await hass.async_add_executor_job(_foto, fotos.map_van(hass) / naam) if fotos.NAAM.match(naam) else None
    tekst = zet_info(gerecht.get("tekst"), Foto=None, Gegeten=None)
    data = {"soort": SOORT, "versie": 1, "naam": gerecht["naam"], "tekst": tekst, "foto": foto}
    return json.dumps(data, ensure_ascii=False, indent=1).encode()


def lees_bestand(ruw: bytes) -> tuple[str, str, bytes | None]:
    """Geef naam, recept en foto, of een duidelijke fout."""
    try:
        data = json.loads(ruw)
        soort = data["soort"]
    except (ValueError, KeyError, TypeError, RecursionError) as fout:
        raise GerechtFout("dit is geen geëxporteerd gerecht") from fout
    if soort == DOMAIN:
        raise GerechtFout("dit is een reservekopie, die zet je terug via Reservekopie")
    naam, tekst, foto = data.get("naam"), data.get("tekst"), data.get("foto")
    if soort != SOORT or data.get("versie") != 1 or not isinstance(naam, str) or not isinstance(tekst, str):
        raise GerechtFout("dit is geen geëxporteerd gerecht")
    naam = " ".join(naam.split())[:100]
    tekst = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", tekst.replace("\r\n", "\n"))
    if not naam or len(tekst) > MAX_TEKST or not lees_recept(tekst)[1]:
        raise GerechtFout("in dit bestand staat geen volledig gerecht")
    try:
        beeld = base64.b64decode(foto, validate=True) if isinstance(foto, str) and foto else None
    except (binascii.Error, ValueError):
        beeld = None
    return naam, zet_info(tekst, Foto=None, Gegeten=None), beeld


def vrije_naam(naam: str, bestaand: set[str]) -> str:
    """'Nasi' wordt 'Nasi 2' als er al een ander gerecht met die naam is."""
    uit, n = naam, 2
    while uit.lower() in bestaand:
        uit, n = f"{naam[:95]} {n}", n + 1
    return uit


async def voeg_toe(hass: HomeAssistant, gegevens: Any, ruw: bytes) -> dict[str, Any]:
    """Zet het gerecht erbij. Wat er al staat, verandert nooit."""
    naam, tekst, beeld = await hass.async_add_executor_job(lees_bestand, ruw)
    opslag = gegevens.opslag

    def _heb_al() -> str | None:
        for g in opslag.lijsten["gerechten"]:
            zelfde = zet_info(g.get("tekst"), Foto=None, Gegeten=None).strip() == tekst.strip()
            if zelfde and re.fullmatch(re.escape(naam.lower()) + r"( \d+)?", g["naam"].lower().strip()):
                return g["naam"]
        return None

    if al := _heb_al():
        return {"naam": al, "nieuw": False}
    foto = None
    if beeld:
        try:
            foto = await hass.async_add_executor_job(fotos.bewaar, fotos.map_van(hass), beeld)
        except fotos.FOUTEN:
            foto = None  # het gerecht zelf is belangrijker dan de foto
    if al := _heb_al():
        return {"naam": al, "nieuw": False}
    naam = vrije_naam(naam, {g["naam"].lower().strip() for g in opslag.lijsten["gerechten"]})
    opslag.lijsten["gerechten"].append(
        {"uid": uuid4().hex, "naam": naam, "af": False, "tekst": zet_info(tekst, Foto=foto), "due": None}
    )
    opslag.bewaar()
    opslag.meld("gerechten")
    return {"naam": naam, "nieuw": True}


class GerechtDownload(HomeAssistantView):
    """Een gerecht downloaden."""

    url = f"/api/{DOMAIN}/gerecht/{{uid}}"
    name = f"api:{DOMAIN}:gerecht:download"

    async def get(self, request: web.Request, uid: str) -> web.Response:
        """Geef het bestand."""
        from . import geladen  # noqa: PLC0415

        hass = request.app[KEY_HASS]
        rijen = entry.runtime_data.opslag.lijsten["gerechten"] if (entry := geladen(hass)) else []
        if not (gerecht := next((g for g in rijen if g["uid"] == uid), None)):
            raise web.HTTPNotFound
        naam = " ".join(re.sub(r"[^\w .-]", " ", gerecht["naam"]).split()).strip(". ") or "gerecht"
        kaal = naam.encode("ascii", "ignore").decode() or "gerecht"
        return web.Response(
            body=await maak_bestand(hass, gerecht),
            content_type="application/json",
            headers={
                "Content-Disposition": f"attachment; filename=\"{kaal}.json\"; filename*=UTF-8''{quote(naam)}.json",
                "Cache-Control": "no-store",
            },
        )


class GerechtImport(HomeAssistantView):
    """Een gerecht toevoegen vanuit een bestand."""

    url = f"/api/{DOMAIN}/gerecht"
    name = f"api:{DOMAIN}:gerecht"

    async def post(self, request: web.Request) -> web.Response:
        """Lees het bestand en voeg het gerecht toe."""
        from . import geladen  # noqa: PLC0415

        hass = request.app[KEY_HASS]
        if not (entry := geladen(hass)):
            raise web.HTTPNotFound
        request._client_max_size = MAX_BYTES  # noqa: SLF001
        try:
            return self.json(await voeg_toe(hass, entry.runtime_data, await request.read()))
        except GerechtFout as fout:
            return self.json_message(str(fout), 400)
