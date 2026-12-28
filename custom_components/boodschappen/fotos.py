"""Eigen foto's bij gerechten, in de map boodschappen_fotos naast je instellingen."""

import io
from pathlib import Path
import re
import secrets
import time

from aiohttp import web
from PIL import Image, ImageOps

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .opslag import Opslag

MAP = f"{DOMAIN}_fotos"
NAAM = re.compile(r"^[0-9a-f]{32}\.jpg$")
IN_TEKST = re.compile(r"\b[0-9a-f]{32}\.jpg\b")
MAX_BYTES = 15_000_000
MAX_PIXELS = 60_000_000
ZIJDE = 1200
FOUTEN = (OSError, ValueError, SyntaxError, Image.DecompressionBombError)


def map_van(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(MAP))


def maak_klein(ruw: bytes) -> bytes:
    """Controleer en verklein. Door opnieuw op te slaan verdwijnen ook de locatie en andere gegevens uit de foto."""
    with Image.open(io.BytesIO(ruw)) as foto:
        if foto.width * foto.height > MAX_PIXELS:
            raise ValueError("te groot")
        foto.draft("RGB", (ZIJDE, ZIJDE))
        recht = ImageOps.exif_transpose(foto)
        recht.thumbnail((ZIJDE, ZIJDE))
        profiel = recht.info.get("icc_profile")
        uit = io.BytesIO()
        kleur = recht.mode == "RGB"
        recht.convert("RGB").save(uit, "JPEG", quality=82, **({"icc_profile": profiel} if profiel and kleur else {}))
    return uit.getvalue()


def bewaar(folder: Path, ruw: bytes) -> str:
    klein = maak_klein(ruw)
    folder.mkdir(exist_ok=True)
    naam = f"{secrets.token_hex(16)}.jpg"
    (folder / naam).write_bytes(klein)
    return naam


class FotoUpload(HomeAssistantView):
    """Foto ontvangen."""

    url = f"/api/{DOMAIN}/foto"
    name = f"api:{DOMAIN}:foto"

    async def post(self, request: web.Request) -> web.Response:
        """Bewaar de foto en geef de naam terug."""
        hass = request.app[KEY_HASS]
        request._client_max_size = MAX_BYTES  # noqa: SLF001
        ruw = await request.read()
        try:
            naam = await hass.async_add_executor_job(bewaar, map_van(hass), ruw)
        except FOUTEN:
            return self.json_message("Dit bestand is geen foto die gebruikt kan worden", 400)
        return self.json({"naam": naam})


class FotoTonen(HomeAssistantView):
    """Foto laten zien. Een plaatje in een pagina kan niet inloggen, daarom is de naam niet te raden."""

    url = f"/api/{DOMAIN}/foto/{{naam}}"
    name = f"api:{DOMAIN}:foto:tonen"
    requires_auth = False

    async def get(self, request: web.Request, naam: str) -> web.StreamResponse:
        """Geef het bestand."""
        hass = request.app[KEY_HASS]
        pad = map_van(hass) / naam
        if not NAAM.match(naam) or not await hass.async_add_executor_job(pad.is_file):
            raise web.HTTPNotFound
        return web.FileResponse(
            pad, headers={"Cache-Control": "private, max-age=2592000", "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff"}
        )


def gebruikt(teksten: list[str | None]) -> set[str]:
    """Namen van foto's die in deze teksten staan."""
    return {n for t in teksten for n in IN_TEKST.findall(t or "")}


async def ruim_op(hass: HomeAssistant, opslag: Opslag) -> None:
    """Verwijder foto's die in geen enkel gerecht en geen enkele reservekopie meer staan."""
    houden = gebruikt([g.get("tekst") for g in opslag.lijsten["gerechten"]])
    kopieen = Path(hass.config.path(f"{DOMAIN}_kopieen"))
    folder = map_van(hass)

    def _weg() -> None:
        if not folder.is_dir():
            return
        blijft = houden | (gebruikt([p.read_text(encoding="utf-8") for p in kopieen.glob("*.json")]) if kopieen.is_dir() else set())
        for pad in folder.iterdir():
            if NAAM.match(pad.name) and pad.name not in blijft and time.time() - pad.stat().st_mtime > 86400:
                pad.unlink(missing_ok=True)

    await hass.async_add_executor_job(_weg)
