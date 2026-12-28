"""Terugkerende boodschappen. Opgeslagen in de instellingen, één per regel: 'melk: 1w 2026-12-28'."""

import datetime as dt
import re
from typing import NamedTuple

from .bakjes import plus_maanden

SLEUTEL = "Terugkerend"
REGEL = re.compile(r"^(.+):\s*(\d{1,3})([dwm])(\d{1,2})?\s+(\d{4}-\d{2}-\d{2})$")


class Herhaling(NamedTuple):
    """Een product dat steeds terugkomt."""

    naam: str
    aantal: int
    eenheid: str  # d, w of m
    vaste_dag: int | None  # dag van de maand, zodat 31 na februari weer 31 wordt
    volgende: dt.date

    def tekst(self) -> str:
        return f"{self.naam}: {self.aantal}{self.eenheid}{self.vaste_dag or ''} {self.volgende.isoformat()}"

    def stap(self) -> Herhaling:
        """De keer daarna."""
        if self.eenheid == "m":
            dag = self.vaste_dag or self.volgende.day
            return self._replace(volgende=plus_maanden(self.volgende, self.aantal, dag), vaste_dag=dag)
        dagen = self.aantal * (7 if self.eenheid == "w" else 1)
        return self._replace(volgende=self.volgende + dt.timedelta(days=dagen))


def lees(regel: str) -> Herhaling | None:
    """Lees één regel; onleesbare regels blijven gewoon staan."""
    if not (m := REGEL.match(regel.strip())) or int(m[2]) < 1:
        return None
    try:
        return Herhaling(m[1].strip(), int(m[2]), m[3], int(m[4]) if m[4] else None, dt.date.fromisoformat(m[5]))
    except ValueError:
        return None


def verwerk(tekst: str | None, vandaag: dt.date) -> tuple[list[str], str]:
    """Wat nu op de lijst moet, en de bijgewerkte tekst. Gemiste keren tellen als één keer."""
    nodig: list[str] = []
    regels: list[str] = []
    for regel in (tekst or "").splitlines():
        if (h := lees(regel)) and h.volgende <= vandaag:
            nodig.append(h.naam)
            while h.volgende <= vandaag:
                h = h.stap()
            regel = h.tekst()
        regels.append(regel)
    return nodig, "\n".join(regels)
