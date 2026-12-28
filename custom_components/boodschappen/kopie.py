"""Reservekopie van gerechten, bakjes, weekmenu en instellingen, in de map boodschappen_kopieen."""

import datetime as dt
import io
import json
from pathlib import Path
import re
from typing import Any
from uuid import uuid4
import zipfile

from aiohttp import web

from homeassistant.components.http import KEY_HASS, KEY_HASS_USER, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from . import fotos
from .const import DOMAIN
from .opslag import Opslag

MAP = f"{DOMAIN}_kopieen"
NAAM = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{9}\.json$")
BEWAREN = 14
LIJSTEN = ("gerechten", "bakjes", "instellingen")
MAX_BYTES = 150_000_000
MAX_JSON = 20_000_000


class KopieFout(Exception):
    """Met een melding die de gebruiker kan lezen."""


def _map(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(MAP))


def inhoud(opslag: Opslag) -> dict[str, Any]:
    """Alles wat bewaard blijft. De boodschappenlijst zelf niet: die is morgen al anders."""
    return {"lijsten": {k: opslag.lijsten[k] for k in LIJSTEN}, "weekmenu": opslag.weekmenu}


def _tekst(gegevens: dict[str, Any]) -> str:
    return json.dumps(
        {"soort": DOMAIN, "versie": 1, "gemaakt": dt_util.now().isoformat(timespec="seconds"), "gegevens": gegevens},
        ensure_ascii=False,
        indent=1,
    )


async def maak(hass: HomeAssistant, opslag: Opslag) -> None:
    """Bewaar een kopie als er sinds de vorige iets is veranderd. De nieuwste veertien blijven staan."""
    gegevens = json.loads(json.dumps(inhoud(opslag)))  # losse kopie, want schrijven gebeurt op de achtergrond
    tekst, naam = _tekst(gegevens), f"{dt_util.now():%Y-%m-%d_%H%M%S%f}"[:-3] + ".json"

    def _schrijf() -> None:
        folder = _map(hass)
        folder.mkdir(exist_ok=True)
        oud = sorted(p for p in folder.iterdir() if NAAM.match(p.name))
        if oud:
            try:
                if json.loads(oud[-1].read_text(encoding="utf-8")).get("gegevens") == gegevens:
                    return
            except ValueError:
                pass
        tijdelijk = folder / f"{naam}.deel"
        tijdelijk.write_text(tekst, encoding="utf-8")
        tijdelijk.replace(folder / naam)
        for p in oud[: max(0, len(oud) + 1 - BEWAREN)]:
            p.unlink(missing_ok=True)

    await hass.async_add_executor_job(_schrijf)


async def overzicht(hass: HomeAssistant) -> list[dict[str, Any]]:
    """De bewaarde kopieën, nieuwste eerst."""

    def _lees() -> list[dict[str, Any]]:
        folder = _map(hass)
        uit = []
        for p in sorted(folder.iterdir(), reverse=True) if folder.is_dir() else []:
            if not NAAM.match(p.name):
                continue
            try:
                d = json.loads(p.read_text(encoding="utf-8"))
                uit.append({"naam": p.name, "gemaakt": d["gemaakt"], "gerechten": len(d["gegevens"]["lijsten"]["gerechten"])})
            except (ValueError, KeyError, TypeError, OSError):
                continue
        return uit

    return await hass.async_add_executor_job(_lees)


def _moment(waarde: Any) -> str:
    """Alleen een echte datum of een echt tijdstip."""
    if not isinstance(waarde, str):
        raise TypeError
    return (dt.datetime if "T" in waarde else dt.date).fromisoformat(waarde).isoformat()


def controleer(ruw: Any) -> dict[str, Any]:
    """Neem alleen over wat klopt, zodat een kapot bestand niets kan beschadigen."""
    try:
        if ruw["soort"] != DOMAIN or ruw["versie"] != 1:
            raise KopieFout("Dit is geen reservekopie van Boodschappen")
        uit: dict[str, Any] = {"lijsten": {}, "weekmenu": []}
        for sleutel in LIJSTEN:
            uids: set[str] = set()
            rijen = []
            for r in ruw["gegevens"]["lijsten"][sleutel]:
                if not isinstance(r["naam"], str) or not isinstance(r.get("tekst"), (str, type(None))):
                    raise TypeError
                uid = r["uid"] if isinstance(r.get("uid"), str) and r["uid"] not in uids else uuid4().hex
                uids.add(uid)
                due = _moment(r["due"]) if r.get("due") else None
                rijen.append({"uid": uid, "naam": r["naam"], "af": bool(r.get("af")), "tekst": r.get("tekst"), "due": due})
            uit["lijsten"][sleutel] = rijen
        for r in ruw["gegevens"]["weekmenu"]:
            if not isinstance(r["naam"], str) or not isinstance(r.get("tekst"), (str, type(None))):
                raise TypeError
            start, eind = _moment(r["start"]), _moment(r["eind"])
            if ("T" in start) != ("T" in eind) or start > eind:
                raise ValueError
            plaats = r["plaats"] if isinstance(r.get("plaats"), str) else None
            uid = r["uid"] if isinstance(r.get("uid"), str) else uuid4().hex
            uit["weekmenu"].append(
                {"uid": uid, "naam": r["naam"], "start": start, "eind": eind, "tekst": r.get("tekst"), "plaats": plaats}
            )
    except (KeyError, TypeError, ValueError, AttributeError) as fout:
        raise KopieFout("Deze reservekopie is beschadigd of niet leesbaar") from fout
    return uit


async def zet_terug(hass: HomeAssistant, opslag: Opslag, ruw: Any, alles: bool) -> dict[str, int]:
    """Zet alles terug, of voeg alleen gerechten toe die er nog niet zijn."""
    nieuw = controleer(ruw)
    await maak(hass, opslag)  # zodat terugzetten zelf ook ongedaan te maken is
    if alles:
        for sleutel in LIJSTEN:
            opslag.lijsten[sleutel][:] = nieuw["lijsten"][sleutel]
        opslag.weekmenu[:] = nieuw["weekmenu"]
        aantal = len(nieuw["lijsten"]["gerechten"])
    else:
        rijen = opslag.lijsten["gerechten"]
        al = {r["naam"].lower().strip() for r in rijen}
        erbij = [{**r, "uid": uuid4().hex} for r in nieuw["lijsten"]["gerechten"] if r["naam"].lower().strip() not in al]
        rijen.extend(erbij)
        aantal = len(erbij)
    await opslag.bewaar_nu()
    opslag.meld()
    return {"gerechten": aantal}


async def lees(hass: HomeAssistant, naam: str) -> Any:
    """Open een bewaarde kopie."""
    if not NAAM.match(naam):
        raise KopieFout("Deze reservekopie bestaat niet")
    try:
        return json.loads(await hass.async_add_executor_job((_map(hass) / naam).read_text, "utf-8"))
    except (OSError, ValueError) as fout:
        raise KopieFout("Deze reservekopie is niet leesbaar") from fout


def _pak_in(folder: Path, tekst: str, namen: set[str]) -> bytes:
    uit = io.BytesIO()
    with zipfile.ZipFile(uit, "w", zipfile.ZIP_DEFLATED) as zak:
        zak.writestr("boodschappen.json", tekst)
        for naam in sorted(namen):
            if (folder / naam).is_file():
                zak.write(folder / naam, f"fotos/{naam}", zipfile.ZIP_STORED)
    return uit.getvalue()


def _pak_uit(folder: Path, ruw: bytes) -> Any:
    """Lees een zip of los json-bestand. Foto's worden opnieuw gecontroleerd."""
    if not zipfile.is_zipfile(io.BytesIO(ruw)):
        if len(ruw) > MAX_JSON:
            raise KopieFout("Dit bestand is te groot")
        return json.loads(ruw)
    with zipfile.ZipFile(io.BytesIO(ruw)) as zak:
        info = zak.getinfo("boodschappen.json")
        if info.file_size > MAX_JSON:
            raise KopieFout("Dit bestand is te groot")
        data = json.loads(zak.read(info))
        controleer(data)
        for i in zak.infolist():
            naam = i.filename.removeprefix("fotos/")
            if not fotos.NAAM.match(naam) or i.file_size > 5_000_000 or (folder / naam).exists():
                continue
            try:
                klein = fotos.maak_klein(zak.read(i))
            except (OSError, ValueError, SyntaxError):
                continue
            folder.mkdir(exist_ok=True)
            (folder / naam).write_bytes(klein)
    return data


class KopieBestand(HomeAssistantView):
    """Reservekopie downloaden en vanaf een bestand terugzetten. Alleen voor beheerders."""

    url = f"/api/{DOMAIN}/kopie"
    name = f"api:{DOMAIN}:kopie"

    async def get(self, request: web.Request) -> web.Response:
        """Geef een zip met alle gegevens en foto's."""
        from . import geladen  # noqa: PLC0415

        hass = request.app[KEY_HASS]
        if not request[KEY_HASS_USER].is_admin:
            raise web.HTTPForbidden
        if not (entry := geladen(hass)):
            raise web.HTTPNotFound
        gegevens = inhoud(entry.runtime_data.opslag)
        namen = fotos.gebruikt([g.get("tekst") for g in gegevens["lijsten"]["gerechten"]])
        zak = await hass.async_add_executor_job(_pak_in, fotos.map_van(hass), _tekst(gegevens), namen)
        bestand = f"boodschappen-{dt_util.now():%Y-%m-%d}.zip"
        return web.Response(
            body=zak,
            content_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{bestand}"', "Cache-Control": "no-store"},
        )

    async def post(self, request: web.Request) -> web.Response:
        """Zet een bestand terug."""
        from . import geladen  # noqa: PLC0415

        hass = request.app[KEY_HASS]
        if not request[KEY_HASS_USER].is_admin:
            raise web.HTTPForbidden
        if not (entry := geladen(hass)):
            raise web.HTTPNotFound
        request._client_max_size = MAX_BYTES  # noqa: SLF001
        ruw = await request.read()
        try:
            data = await hass.async_add_executor_job(_pak_uit, fotos.map_van(hass), ruw)
            return self.json(
                await zet_terug(hass, entry.runtime_data.opslag, data, request.query.get("wijze") == "alles")
            )
        except KopieFout as fout:
            return self.json_message(str(fout), 400)
        except (ValueError, KeyError, RecursionError, zipfile.BadZipFile, OSError, RuntimeError, NotImplementedError):
            return self.json_message("Dit is geen reservekopie van Boodschappen", 400)
