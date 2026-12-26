"""Nederlandse zinnen voor Assist. Deze werken zonder AI en kosten dus niets."""

from collections.abc import Awaitable, Callable
import datetime as dt
import re
from typing import Any

from homeassistant.components.conversation import (
    HOME_ASSISTANT_AGENT,
    ConversationInput,
    async_converse,
)
from homeassistant.components.conversation.agent_manager import get_agent_manager
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util

from .acties import _entry, gerecht_op_lijst, lees_lijst, start_timer, todo
from .const import AANTAL_TIMERS
from .timers import LOOPT, PAUZE

LIJST = "(de|mijn|het) (lijst|lijstje|boodschappenlijst|boodschappenlijstje)"
DAGEN = ("maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag")
WOORDEN = {
    "een": 1, "één": 1, "twee": 2, "drie": 3, "vier": 4, "vijf": 5, "zes": 6, "zeven": 7, "acht": 8, "negen": 9,
    "tien": 10, "elf": 11, "twaalf": 12, "dertien": 13, "veertien": 14, "vijftien": 15, "twintig": 20,
    "vijfentwintig": 25, "dertig": 30, "veertig": 40, "vijfenveertig": 45, "zestig": 60,
}  # fmt: skip

ZINNEN: dict[str, list[str]] = {
    "vandaag": [
        "wat eten we [vandaag|vanavond]",
        "wat eet ik [vandaag|vanavond]",
        "wat gaan we [vandaag|vanavond] eten",
        "wat ga ik [vandaag|vanavond] eten",
        "wat staat er [vandaag|vanavond] op het menu",
    ],
    "morgen": [
        "wat eten we morgen",
        "wat eet ik morgen",
        "wat gaan we morgen eten",
        "wat ga ik morgen eten",
        "wat staat er morgen op het menu",
    ],
    "week": ["wat eten we deze week", "wat eet ik deze week", "wat staat er deze week op het menu"],
    "bakje": ["wat zit er [nog] in bakje [nummer] {nr}", "wat zit [er] in bakje [nummer] {nr}"],
    "bakjes": [
        "welke bakjes heb ik [nog]",
        "welke bakjes zijn [er] [nog] gevuld",
        "wat zit er [nog] in (de|mijn) bakjes",
        "wat heb ik nog in (de|mijn) bakjes",
        "wat (zit|ligt) er [nog] in (de|mijn) (vriezer|koelkast)",
        "wat heb ik nog in de (vriezer|koelkast)",
    ],
    "leeg": ["bakje [nummer] {nr} is (leeg|op|opgegeten)"],
    "lijst": [
        "wat staat er [nog] op (de|mijn) (lijst|boodschappenlijst|boodschappenlijstje)",
        "wat moet ik [nog] (kopen|halen)",
        "welke boodschappen moet ik [nog] (doen|halen)",
    ],
    "gerecht": [
        "zet {gerecht} voor {personen} (persoon|personen) op (de|mijn) (lijst|boodschappenlijst)",
        "ik wil {gerecht} (maken|koken|eten) voor {personen} (persoon|personen)",
    ],
    "timer": [
        "(start|zet|maak) [een] (timer|kooktimer) van {minuten} (minuut|minuten) voor [de|het] {naam}",
        "(start|zet|maak) [een] (timer|kooktimer) voor [de|het] {naam} van {minuten} (minuut|minuten)",
        "(start|zet|maak) [een] (timer|kooktimer) van {minuten} (minuut|minuten)",
    ],
    "timers": [
        "welke (timers|kooktimers) lopen er [nog]",
        "hoe lang [duurt het] nog",
        "hoelang [duurt het] nog",
        "hoeveel tijd is er nog",
    ],
    "erbij": [
        "{product} toevoegen",
        f"{{product}} toevoegen (aan|op) {LIJST}",
        f"{{product}} (aan|op) {LIJST} toevoegen",
        f"{{product}} op {LIJST} zetten",
        "voeg {product} toe",
        f"voeg {{product}} toe (aan|op) {LIJST}",
        f"voeg {{product}} (aan|op) {LIJST} toe",
        f"(zet|doe|schrijf) {{product}} op {LIJST}",
        "(ik heb|we hebben|wij hebben) {product} nodig",
    ],
    "eraf": [
        f"(haal|verwijder|streep) {{product}} van {LIJST} [af]",
        f"{{product}} van {LIJST} (halen|afhalen|verwijderen)",
        f"{{product}} kan van {LIJST} [af]",
    ],
    "help": ["help", "wat (kan|kun) (je|jij) [allemaal]"],
}


def getal(tekst: str) -> float:
    """'drie' of '2,5' als getal, 0 als het geen getal is."""
    tekst = tekst.lower().strip()
    if tekst in WOORDEN:
        return WOORDEN[tekst]
    try:
        return float(tekst.replace(",", "."))
    except ValueError:
        return 0


def mooi(n: float) -> str:
    """10 in plaats van 10.0."""
    return str(int(n)) if n == int(n) else str(n).replace(".", ",")


def producten(zin: str, slot: str) -> list[str]:
    """Haal losse producten uit de zin. Assist laat komma's weg, dus zoek de woorden terug in de zin zelf."""
    woorden, heel = slot.split(), zin.split()
    kaal = [re.sub(r"[,.!?]", "", w).lower() for w in heel]
    zoek = [re.sub(r"[,.!?]", "", w).lower() for w in woorden]
    tekst = slot
    for i in range(len(heel) - len(woorden) + 1):
        if kaal[i : i + len(woorden)] == zoek:
            tekst = " ".join(heel[i : i + len(woorden)])
    for patroon in (
        r"^(kan|kun|wil|zou) (je|jij|u) ",
        r"^((ook|nog|even|graag|alsjeblieft) )+",
        r"( (ook|nog|even|graag|alsjeblieft))+$",
    ):
        tekst = re.sub(patroon, "", tekst, flags=re.IGNORECASE)
    # een komma tussen cijfers hoort bij de hoeveelheid: 1,5 liter melk
    return [p.strip(" .!?") for p in re.split(r",(?!\d)| en ", tekst) if p.strip(" .!?")]


def _op_lijst(items: list[dict[str, Any]], product: str) -> str | None:
    """Zoek een product op de lijst, ook als er een hoeveelheid voor staat."""
    gevonden = None
    for i in items:
        s = i["summary"].lower()
        d = s.split(" ")
        if product.lower() in ([s, " ".join(d[1:]), " ".join(d[2:])] if s[:1].isdigit() else [s]):
            gevonden = i["uid"]
    return gevonden


def _en(woorden: list[str]) -> str:
    tekst = ", ".join(woorden[:-1]) + " en " + woorden[-1] if len(woorden) > 1 else woorden[0]
    return tekst[:1].upper() + tekst[1:]


async def _menu(hass: HomeAssistant, soort: str) -> str:
    kalender = _entry(hass).runtime_data.ids["kalender"]
    van = dt_util.start_of_local_day() + dt.timedelta(days=1 if soort == "morgen" else 0)
    tot = van + dt.timedelta(days=7 if soort == "week" else 1)
    antwoord = await hass.services.async_call(
        "calendar",
        "get_events",
        {"start_date_time": van, "end_date_time": tot},
        target={"entity_id": kalender},
        blocking=True,
        return_response=True,
    )
    events = antwoord[kalender]["events"]
    if not events:
        return f"Er staat {'de komende zeven dagen' if soort == 'week' else soort} nog niets in je weekplanning."
    if soort == "week":
        return "Komende week: " + ", ".join(
            f"{DAGEN[dt.date.fromisoformat(e['start'][:10]).weekday()]} {e['summary']}" for e in events
        ) + "."
    return f"{soort.capitalize()} eet je {' en '.join(e['summary'] for e in events)}."


async def _bakjes(hass: HomeAssistant, soort: str, nr: int) -> str:
    lijst = _entry(hass).runtime_data.ids["bakjes"]
    items = await lees_lijst(hass, lijst)
    if soort != "bakjes":
        items = [i for i in items if re.match(rf"bakje {nr} *:", i["summary"], re.IGNORECASE)]
    if soort == "leeg" and items:
        await todo(hass, "remove_item", lijst, item=[i["uid"] for i in items])
        return f"Bakje {nr} is weer vrij."
    if not items:
        return "Alle bakjes zijn leeg." if soort == "bakjes" else f"Bakje {nr} is leeg."
    return ". ".join(
        re.sub(r" *\((vriezer|koelkast), *([0-9-]+)\)$", r" (\1, sinds \2)", i["summary"]) for i in items
    ) + "."


async def _erbij_eraf(hass: HomeAssistant, soort: str, zin: str, slot: str) -> str | None:
    if soort == "erbij" and re.search(r" voor \S+ (persoon|personen)$", slot):
        return None  # dit is een gerecht; de andere zin geeft antwoord
    lijst = _entry(hass).runtime_data.ids["lijst"]
    items = await lees_lijst(hass, lijst)
    wel: list[str] = []
    niet: list[str] = []
    uids: list[str] = []
    for p in producten(zin, slot):
        if uid := _op_lijst(items, p):
            wel.append(p)
            uids.append(uid)
        else:
            niet.append(p)
    delen = []
    if soort == "erbij":
        for p in niet:
            await todo(hass, "add_item", lijst, item=p)
        if niet:
            delen.append(f"{_en(niet)} toegevoegd aan je boodschappenlijst.")
        if wel:
            delen.append(f"{_en(wel)} stond er al op.")
    else:
        if uids:
            await todo(hass, "remove_item", lijst, item=list(dict.fromkeys(uids)))
            delen.append(f"{_en(wel)} van je lijst gehaald.")
        if niet:
            delen.append(f"{_en(niet)} staat niet op je lijst.")
    return " ".join(delen) or "Ik begreep niet welk product je bedoelt."


def _timers(hass: HomeAssistant) -> str:
    timers = _entry(hass).runtime_data.timers
    delen = []
    for nr in range(1, AANTAL_TIMERS + 1):
        t = timers.lees(nr)
        if t["stand"] == LOOPT:
            s = max(0, int((dt.datetime.fromisoformat(t["eind"]) - dt_util.utcnow()).total_seconds()))
            delen.append(f"{t['naam']} nog {s // 60} minuten en {s % 60} seconden")
        elif t["stand"] == PAUZE:
            delen.append(f"{t['naam']} staat op pauze")
    return ", ".join(delen) + "." if delen else "Er lopen geen kooktimers."


def _is_recept(zin: str) -> bool:
    """Een geplakt recept kan toevallig eindigen op 'toevoegen', maar is geen product voor op de lijst."""
    return len(zin) > 150 or re.search(r"\brecept\b", zin, re.IGNORECASE) is not None


async def _vraag_ai(hass: HomeAssistant, invoer: ConversationInput) -> str:
    """Geef de tekst door aan de AI-assistent van dit gesprek, als die er is."""
    if invoer.agent_id in (None, HOME_ASSISTANT_AGENT):
        return "Van een recept een gerecht maken kan alleen met een AI-assistent, bijvoorbeeld Claude."
    uitkomst = await async_converse(
        hass,
        invoer.text,
        None,  # een eigen gesprek, want het huidige is nog bezig met deze zin
        invoer.context,
        language=invoer.language,
        agent_id=invoer.agent_id,
        device_id=invoer.device_id,
        satellite_id=invoer.satellite_id,
    )
    return uitkomst.response.speech.get("plain", {}).get("speech", "")


async def _antwoord(hass: HomeAssistant, soort: str, zin: str, s: dict[str, str]) -> str | None:
    if soort in ("vandaag", "morgen", "week"):
        return await _menu(hass, soort)
    if soort in ("bakje", "bakjes", "leeg"):
        return await _bakjes(hass, soort, int(getal(s.get("nr", ""))))
    if soort == "lijst":
        items = [i["summary"] for i in await lees_lijst(hass, _entry(hass).runtime_data.ids["lijst"])]
        if not items:
            return "Je boodschappenlijst is leeg."
        aantal = "staat 1 ding" if len(items) == 1 else f"staan {len(items)} dingen"
        return f"Op je lijst {aantal}: {', '.join(items)}."
    if soort == "gerecht":
        if (n := int(getal(s["personen"]))) < 1:
            return "Ik begreep het aantal personen niet. Probeer het met een cijfer."
        r = await gerecht_op_lijst(hass, s["gerecht"], n)
        if not r["op_de_lijst"]:
            return f"Voor {r['gerecht']} heb je alles al in huis."
        return f"{r['gerecht']} voor {n} staat op je lijst: {', '.join(r['op_de_lijst'])}."
    if soort == "timer":
        if (m := getal(s["minuten"])) <= 0:
            return "Ik begreep het aantal minuten niet. Probeer het met een cijfer."
        naam = (s.get("naam") or "Timer").strip().capitalize()
        start_timer(hass, naam, m)
        return f"Timer {naam} loopt: {mooi(m)} {'minuut' if m == 1 else 'minuten'}."
    if soort == "timers":
        return _timers(hass)
    if soort in ("erbij", "eraf"):
        return await _erbij_eraf(hass, soort, zin, s["product"])
    return (
        "Voor eten en boodschappen kun je bijvoorbeeld zeggen: wat eten we vandaag, wat zit er in bakje 3, "
        "bakje 3 is leeg, wat staat er op mijn lijst, zet melk op mijn boodschappenlijst, "
        "zet spaghetti voor 3 personen op de lijst, of start een timer van 10 minuten voor de pasta."
    )


@callback
def registreer_zinnen(hass: HomeAssistant) -> CALLBACK_TYPE:
    """Meld de zinnen aan bij Assist."""

    def _maak(soort: str) -> Callable[[ConversationInput, Any], Awaitable[str | None]]:
        async def _zin(invoer: ConversationInput, resultaat: Any) -> str | None:
            if soort in ("erbij", "eraf", "gerecht") and _is_recept(invoer.text):
                return await _vraag_ai(hass, invoer)
            slots = {k: str(e.value).strip() for k, e in resultaat.entities.items()}
            try:
                return await _antwoord(hass, soort, invoer.text, slots)
            except HomeAssistantError as fout:
                return str(fout)

        return _zin

    beheer = get_agent_manager(hass)
    stoppen = [
        beheer.register_trigger(sentences=zinnen, trigger_callback=_maak(soort)) for soort, zinnen in ZINNEN.items()
    ]

    @callback
    def _stop() -> None:
        for stop in stoppen:
            stop()

    return _stop
