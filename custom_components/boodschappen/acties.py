"""Acties (services) van de integratie."""

import datetime as dt
import re
from typing import Any

import probatio

from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
    callback,
)
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.util import dt as dt_util

from . import herhaal
from .bakjes import houdbaar_tot, lees_bakje, schrijf_bakje
from .const import AANTAL_TIMERS, CONF_BAKJES, DOMAIN, LIJSTEN, STANDAARD_BAKJES
from .productnamen import Productnamen, hoeveelheid
from .recepten import maak_plan, ontleed, splits, zelfde, zet_info


def _entry(hass: HomeAssistant):
    from . import geladen  # noqa: PLC0415 - anders importeren ze elkaar in een kringetje

    if not (entry := geladen(hass)):
        raise ServiceValidationError("Boodschappen is niet ingesteld")
    return entry


async def lees_lijst(hass: HomeAssistant, entity_id: str, alles: bool = False) -> list[dict[str, Any]]:
    """Haal de regels van een takenlijst op."""
    status = ["needs_action", "completed"] if alles else ["needs_action"]
    antwoord = await hass.services.async_call(
        "todo", "get_items", {"status": status}, target={"entity_id": entity_id}, blocking=True, return_response=True
    )
    return antwoord[entity_id]["items"] if entity_id in antwoord else []


async def todo(hass: HomeAssistant, actie: str, entity_id: str, **data: Any) -> None:
    """Wijzig een takenlijst."""
    await hass.services.async_call("todo", actie, data, target={"entity_id": entity_id}, blocking=True)


def zoek_gerecht(gerechten: list[dict[str, Any]], naam: str) -> dict[str, Any]:
    """Zoek op naam: eerst precies, dan een deel van de naam."""
    q = naam.lower().strip()
    precies = [g for g in gerechten if g["summary"].lower().strip() == q]
    deel = [g for g in gerechten if q and (q in g["summary"].lower() or g["summary"].lower().strip() in q)]
    gevonden = precies[:1] or deel
    if len(gevonden) == 1:
        return gevonden[0]
    if gevonden:
        raise ServiceValidationError("Meerdere gerechten passen: " + ", ".join(g["summary"] for g in gevonden))
    raise ServiceValidationError(
        "Gerecht niet gevonden. Beschikbaar: " + (", ".join(g["summary"] for g in gerechten) or "nog geen gerechten")
    )


async def gerecht_op_lijst(
    hass: HomeAssistant,
    gerecht: str,
    personen: float | None = None,
    overslaan: list[str] | None = None,
    voorraad_meenemen: bool = False,
    dag: dt.date | None = None,
) -> dict[str, Any]:
    """Zet de ingrediënten van een gerecht op de boodschappenlijst."""
    async with _entry(hass).runtime_data.slot:
        return await _gerecht_op_lijst(hass, gerecht, personen, overslaan, voorraad_meenemen, dag)


async def _gerecht_op_lijst(
    hass: HomeAssistant,
    gerecht: str,
    personen: float | None,
    overslaan: list[str] | None,
    voorraad_meenemen: bool,
    dag: dt.date | None,
) -> dict[str, Any]:
    gegevens = _entry(hass).runtime_data
    ids = gegevens.ids
    g = zoek_gerecht(await lees_lijst(hass, ids["gerechten"], alles=True), gerecht)
    weg = list(overslaan or [])
    if not voorraad_meenemen:
        for i in await lees_lijst(hass, ids["instellingen"], alles=True):
            if i["summary"] == "Vaste voorraad":
                weg += [r.strip() for r in (i.get("description") or "").splitlines() if r.strip()]
    plan = maak_plan(await lees_lijst(hass, ids["lijst"]), g.get("description"), personen, weg)
    for p in plan:
        if not p["wijzig"]:
            continue
        if p["uid"]:
            await todo(hass, "update_item", ids["lijst"], item=p["uid"], rename=p["tekst"])
        else:
            await todo(hass, "add_item", ids["lijst"], item=p["tekst"])
    if dag:  # onthoud in de planning dat dit al op de lijst staat
        for r in gegevens.opslag.weekmenu:
            if r["start"][:10] == dag.isoformat() and r["naam"].lower().strip() == g["summary"].lower().strip():
                if not re.search(r"^op boodschappenlijst$", r.get("tekst") or "", re.IGNORECASE | re.MULTILINE):
                    r["tekst"] = ((r.get("tekst") or "") + "\nOp boodschappenlijst").strip()
        gegevens.opslag.bewaar()
        gegevens.opslag.meld("weekmenu")
    return {"gerecht": g["summary"], "op_de_lijst": [p["tekst"] for p in plan]}


async def _product(hass: HomeAssistant, lijst: str, product: str, ophogen: bool = True) -> str:
    """Zet één product op de lijst en vertel wat er is gebeurd: nieuw, opgeteld of stond_er_al."""
    items = await lees_lijst(hass, lijst, alles=True)
    open_ = [i for i in items if i["status"] != "completed"]
    naam = ontleed(product).naam
    if not ophogen and any(zelfde(ontleed(i["summary"]).naam, naam) for i in open_):
        return "stond_er_al"
    plan = maak_plan(open_, f"1 personen\n{product}", 1, [])
    if plan and plan[0]["uid"]:
        if not plan[0]["wijzig"]:
            return "stond_er_al"
        await todo(hass, "update_item", lijst, item=plan[0]["uid"], rename=plan[0]["tekst"])
        return "opgeteld"
    if oud := next((i for i in items if i["status"] == "completed" and zelfde(ontleed(i["summary"]).naam, naam)), None):
        extra = {} if oud["summary"] == product else {"rename": product}
        await todo(hass, "update_item", lijst, item=oud["uid"], status="needs_action", **extra)
    else:
        await todo(hass, "add_item", lijst, item=product)
    return "nieuw"


async def product_toevoegen(hass: HomeAssistant, product: str) -> dict[str, Any]:
    """Zet een product op de lijst en tel op als het er al staat."""
    gegevens = _entry(hass).runtime_data
    product = " ".join(product.split())[:200]
    if not product:
        raise ServiceValidationError("Vul een product in")
    async with gegevens.slot:
        return {"product": product, "resultaat": await _product(hass, gegevens.ids["lijst"], product)}


async def herhaal_nu(hass: HomeAssistant) -> list[str]:
    """Zet terugkerende boodschappen die aan de beurt zijn op de lijst."""
    gegevens = _entry(hass).runtime_data
    async with gegevens.slot:
        rij = next((r for r in gegevens.opslag.lijsten["instellingen"] if r["naam"] == herhaal.SLEUTEL), None)
        if not rij:
            return []
        nodig, tekst = herhaal.verwerk(rij.get("tekst"), dt_util.now().date())
        if not nodig:
            return []
        erbij = [p for p in nodig if await _product(hass, gegevens.ids["lijst"], p, ophogen=False) == "nieuw"]
        rij["tekst"] = tekst
        gegevens.opslag.bewaar()
        gegevens.opslag.meld("instellingen")
        return erbij


async def klaar_met_koken(
    hass: HomeAssistant, gerecht: str, vriezer: int = 0, koelkast: int = 0, nummers: list[int] | None = None
) -> dict[str, Any]:
    """Doe de porties die over zijn in vrije bakjes en onthoud dat dit vandaag is gegeten."""
    entry = _entry(hass)
    gegevens = entry.runtime_data
    gerecht = " ".join(gerecht.split())[:100]
    if not gerecht:
        raise ServiceValidationError("Vul in wat je hebt gekookt")
    async with gegevens.slot:
        aantal, max_ = vriezer + koelkast, int(entry.options.get(CONF_BAKJES, STANDAARD_BAKJES))
        bezet = {b.nr for i in await lees_lijst(hass, gegevens.ids["bakjes"]) if (b := lees_bakje(i))}
        vrij = [n for n in range(1, max_ + 1) if n not in bezet]
        if nummers:
            if len(set(nummers)) != aantal:
                raise ServiceValidationError("Kies evenveel bakjes als porties")
            if al := [n for n in nummers if n not in vrij]:
                raise ServiceValidationError(f"Bakje {al[0]} is niet vrij")
        elif len(vrij) < aantal:
            raise ServiceValidationError(f"Er zijn nog maar {len(vrij)} bakjes vrij")
        vandaag = dt_util.now().date()
        uit = []
        for nr, plek in zip(nummers or vrij, ["vriezer"] * vriezer + ["koelkast"] * koelkast, strict=False):
            await todo(
                hass,
                "add_item",
                gegevens.ids["bakjes"],
                item=schrijf_bakje(nr, gerecht, plek, vandaag),
                due_date=houdbaar_tot(plek, vandaag).isoformat(),
            )
            uit.append({"bakje": nr, "plek": plek})
        for g in gegevens.opslag.lijsten["gerechten"]:
            if g["naam"].lower().strip() == gerecht.lower():
                g["tekst"] = zet_info(g.get("tekst"), Gegeten=vandaag.isoformat())
                gegevens.opslag.bewaar()
                gegevens.opslag.meld("gerechten")
        return {"gerecht": gerecht, "bakjes": uit}


def _regels(teksten: list[str]) -> list[str]:
    """Eén nette regel per tekst, zonder opsommingsteken of nummer van een stap."""
    schoon = (re.sub(r"^\s*(?:[-*•]\s*|\d+[.)]\s+)", "", re.sub(r"\s+", " ", t)).strip() for t in teksten)
    return [t for t in schoon if t]


def _ingredient(regel: str, producten: Productnamen) -> str:
    """Zet een regel uit een recept om naar iets waarmee de lijst kan rekenen."""
    voor, naam = splits(hoeveelheid(regel))
    return voor + producten.herken(naam)


async def maak_gerecht(
    hass: HomeAssistant,
    naam: str,
    personen: int,
    ingredienten: list[str],
    bereiding: list[str] | None = None,
    timers: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Sla een nieuw gerecht op, in dezelfde vorm als de kaart."""
    gegevens = _entry(hass).runtime_data
    lijst = gegevens.ids["gerechten"]
    naam = " ".join(naam.split())
    ingredienten = [_ingredient(r, gegevens.producten) for r in _regels(ingredienten)]
    stappen = _regels(bereiding or [])
    if not naam or not ingredienten:
        raise ServiceValidationError("Een gerecht heeft een naam en minstens één ingrediënt nodig")
    if any(g["summary"].lower().strip() == naam.lower() for g in await lees_lijst(hass, lijst, alles=True)):
        raise ServiceValidationError(f"Er is al een gerecht met de naam {naam}")
    wekkers = {" ".join(t["naam"].replace(":", " ").split()): t["minuten"] for t in timers or []}
    tekst = f"{personen} personen\n" + "\n".join(ingredienten)
    if stappen:
        tekst += "\n\nBereiding:\n" + "\n".join(stappen)
    if wekkers:
        tekst += "\n\nTimers:\n" + "\n".join(f"{n}: {f'{m:g}'.replace('.', ',')} min" for n, m in wekkers.items())
    await todo(hass, "add_item", lijst, item=naam, description=tekst)
    return {
        "opgeslagen": naam,
        "personen": personen,
        "ingredienten": ingredienten,
        "stappen": len(stappen),
        "timers": len(wekkers),
    }


def start_timer(hass: HomeAssistant, naam: str, minuten: float) -> dict[str, Any]:
    """Start een kooktimer."""
    return {"gestart": naam, "nummer": _entry(hass).runtime_data.timers.start(naam, minuten)}


async def _overnemen(hass: HomeAssistant, bronnen: dict[str, str]) -> dict[str, int]:
    """Kopieer bestaande lijsten en een agenda. Wat er al staat, wordt overgeslagen."""
    entry = _entry(hass)
    ids, opslag = entry.runtime_data.ids, entry.runtime_data.opslag
    uit: dict[str, int] = {}
    for sleutel in LIJSTEN:
        if not (bron := bronnen.get(sleutel)) or bron == ids[sleutel]:
            continue
        al = {i["summary"].lower().strip() for i in await lees_lijst(hass, ids[sleutel], alles=True)}
        uit[sleutel] = 0
        for i in await lees_lijst(hass, bron, alles=True):
            if i["summary"].lower().strip() in al:
                continue
            extra = {"description": i["description"]} if i.get("description") else {}
            if due := i.get("due"):
                extra["due_datetime" if "T" in due else "due_date"] = due
            await todo(hass, "add_item", ids[sleutel], item=i["summary"], **extra)
            if i["status"] == "completed":
                nieuw = (await lees_lijst(hass, ids[sleutel]))[-1]
                await todo(hass, "update_item", ids[sleutel], item=nieuw["uid"], status="completed")
            uit[sleutel] += 1
    if (bron := bronnen.get("weekmenu")) and bron != ids["kalender"]:
        nu = dt_util.now()
        antwoord = await hass.services.async_call(
            "calendar",
            "get_events",
            {"start_date_time": nu - dt.timedelta(days=60), "end_date_time": nu + dt.timedelta(days=365)},
            target={"entity_id": bron},
            blocking=True,
            return_response=True,
        )
        al = {(r["naam"], r["start"]) for r in opslag.weekmenu}
        uit["weekmenu"] = 0
        for e in antwoord[bron]["events"]:
            if (e["summary"], e["start"]) in al:
                continue
            soort = "date_time" if "T" in e["start"] else "date"
            await hass.services.async_call(
                "calendar",
                "create_event",
                {
                    "summary": e["summary"],
                    f"start_{soort}": e["start"],
                    f"end_{soort}": e["end"],
                    **({"description": e["description"]} if e.get("description") else {}),
                },
                target={"entity_id": ids["kalender"]},
                blocking=True,
            )
            uit["weekmenu"] += 1
    return uit


@callback
def registreer_acties(hass: HomeAssistant) -> None:
    """Meld alle acties aan."""
    nummer = probatio.All(probatio.Coerce(int), probatio.Range(min=1, max=AANTAL_TIMERS))
    porties = probatio.All(probatio.Coerce(int), probatio.Range(min=0, max=60))

    async def _gerecht(call: ServiceCall) -> ServiceResponse:
        return await gerecht_op_lijst(hass, **call.data)

    async def _product_erbij(call: ServiceCall) -> ServiceResponse:
        return await product_toevoegen(hass, call.data["product"])

    async def _gekookt(call: ServiceCall) -> ServiceResponse:
        return await klaar_met_koken(hass, **call.data)

    async def _start(call: ServiceCall) -> ServiceResponse:
        return start_timer(hass, call.data["naam"], call.data["minuten"])

    async def _pauze(call: ServiceCall) -> None:
        _entry(hass).runtime_data.timers.pauze(call.data["nummer"])

    async def _stop(call: ServiceCall) -> None:
        _entry(hass).runtime_data.timers.stop(call.data["nummer"])

    async def _over(call: ServiceCall) -> ServiceResponse:
        return await _overnemen(hass, dict(call.data))

    async def _export(call: ServiceCall) -> ServiceResponse:
        rijen = await lees_lijst(hass, _entry(hass).runtime_data.ids["gerechten"], alles=True)
        return {"gerechten": [{"naam": g["summary"], "tekst": g.get("description") or ""} for g in rijen]}

    async def _import(call: ServiceCall) -> ServiceResponse:
        lijst = _entry(hass).runtime_data.ids["gerechten"]
        al = {g["summary"].lower().strip() for g in await lees_lijst(hass, lijst, alles=True)}
        nieuw = [g for g in call.data["gerechten"] if g["naam"].lower().strip() not in al]
        for g in nieuw:
            await todo(hass, "add_item", lijst, item=g["naam"], description=g["tekst"])
        return {"toegevoegd": len(nieuw), "overgeslagen": len(call.data["gerechten"]) - len(nieuw)}

    acties = {
        "gerecht_op_lijst": (
            _gerecht,
            {
                probatio.Required("gerecht"): cv.string,
                probatio.Optional("personen"): probatio.All(probatio.Coerce(float), probatio.Range(min=1, max=50)),
                probatio.Optional("overslaan"): probatio.All(cv.ensure_list, [cv.string]),
                probatio.Optional("voorraad_meenemen"): cv.boolean,
                probatio.Optional("dag"): cv.date,
            },
            SupportsResponse.OPTIONAL,
        ),
        "product_toevoegen": (_product_erbij, {probatio.Required("product"): cv.string}, SupportsResponse.OPTIONAL),
        "klaar_met_koken": (
            _gekookt,
            {
                probatio.Required("gerecht"): cv.string,
                probatio.Optional("vriezer"): porties,
                probatio.Optional("koelkast"): porties,
                probatio.Optional("nummers"): probatio.All(cv.ensure_list, [cv.positive_int]),
            },
            SupportsResponse.OPTIONAL,
        ),
        "kooktimer_starten": (
            _start,
            {
                probatio.Required("naam"): cv.string,
                probatio.Required("minuten"): probatio.All(probatio.Coerce(float), probatio.Range(min=0.1, max=1440)),
            },
            SupportsResponse.OPTIONAL,
        ),
        "kooktimer_pauzeren": (_pauze, {probatio.Required("nummer"): nummer}, SupportsResponse.NONE),
        "kooktimer_stoppen": (_stop, {probatio.Required("nummer"): nummer}, SupportsResponse.NONE),
        "overnemen": (
            _over,
            {
                **{probatio.Optional(k): cv.entity_domain("todo") for k in LIJSTEN},
                probatio.Optional("weekmenu"): cv.entity_domain("calendar"),
            },
            SupportsResponse.OPTIONAL,
        ),
        "gerechten_exporteren": (_export, {}, SupportsResponse.ONLY),
        "gerechten_importeren": (
            _import,
            {
                probatio.Required("gerechten"): [
                    {
                        probatio.Required("naam"): probatio.All(cv.string, probatio.Length(min=1)),
                        probatio.Required("tekst"): cv.string,
                    }
                ]
            },
            SupportsResponse.OPTIONAL,
        ),
    }
    for naam, (functie, schema, antwoord) in acties.items():
        hass.services.async_register(DOMAIN, naam, functie, probatio.Schema(schema), supports_response=antwoord)
