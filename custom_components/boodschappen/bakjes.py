"""Rekenen met bakjes. Zelfde regels als de kaart (frontend/kaart.js)."""

import calendar
import datetime as dt
import re
from typing import Any, NamedTuple

BAKJE = re.compile(
    r"^bakje\s+(\d+)\s*:\s*(.+?)(?:\s*\((vriezer|koelkast)(?:,\s*(\d{1,2})-(\d{1,2})-(\d{4}))?\))?$", re.IGNORECASE
)


class Bakje(NamedTuple):
    """Een gevuld bakje."""

    uid: str
    nr: int
    naam: str
    plek: str
    sinds: dt.date | None
    tot: dt.date | None


def plus_maanden(dag: dt.date, maanden: int, vaste_dag: int | None = None) -> dt.date:
    """Zelfde dag in een latere maand, of de laatste dag als die maand korter is."""
    jaar, maand = divmod(dag.year * 12 + dag.month - 1 + maanden, 12)
    return dt.date(jaar, maand + 1, min(vaste_dag or dag.day, calendar.monthrange(jaar, maand + 1)[1]))


def houdbaar_tot(plek: str, sinds: dt.date) -> dt.date:
    """Koelkast 2 dagen, vriezer 3 maanden (richtlijn Voedingscentrum)."""
    return sinds + dt.timedelta(days=2) if plek == "koelkast" else plus_maanden(sinds, 3)


def lees_bakje(item: dict[str, Any]) -> Bakje | None:
    """'Bakje 3: Chili (vriezer, 25-12-2026)'."""
    if not (m := BAKJE.match(item["summary"].strip())):
        return None
    plek = (m[3] or "vriezer").lower()
    try:
        sinds = dt.date(int(m[6]), int(m[5]), int(m[4])) if m[4] else None
    except ValueError:
        sinds = None
    return Bakje(item["uid"], int(m[1]), m[2], plek, sinds, houdbaar_tot(plek, sinds) if sinds else None)


def schrijf_bakje(nr: int, naam: str, plek: str, sinds: dt.date) -> str:
    """De regel voor in de takenlijst."""
    return f"Bakje {nr}: {naam} ({plek}, {sinds:%d-%m-%Y})"


def oudste_eerst(bakjes: list[Bakje]) -> list[Bakje]:
    """Wat het eerst op moet, vooraan."""
    return sorted(bakjes, key=lambda b: (b.tot or dt.date.max, b.nr))


def verdeel(menu: list[dict[str, Any]], bakjes: list[Bakje], vandaag: dt.date) -> list[tuple[dt.date, Bakje]]:
    """Koppel het weekmenu aan de bakjes. Elk bakje telt één keer mee, het oudste eerst."""
    vrij = oudste_eerst(bakjes)
    uit: list[tuple[dt.date, Bakje]] = []
    for r in sorted(menu, key=lambda r: r["start"]):
        dag = dt.date.fromisoformat(r["start"][:10])
        if dag < vandaag or re.search(r"^vers koken$", r.get("tekst") or "", re.IGNORECASE | re.MULTILINE):
            continue
        for b in vrij:
            if b.naam.lower().strip() == r["naam"].lower().strip():
                vrij.remove(b)
                uit.append((dag, b))
                break
    return uit
