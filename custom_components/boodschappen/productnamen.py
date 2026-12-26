"""Zet ingrediënten uit een recept om naar de namen uit de productenlijst van de kaart."""

import json
from pathlib import Path
import re

# woorden die niets zeggen over welk product het is
VULLING = re.compile(
    r"\b(verse?|extra|vergine|vierge|geraspte?|grote?|kleine?|middelgrote?|rijpe?|fijne?|fijngesneden|fijngehakte?"
    r"|gehakte?|gesneden|gesnipperde?|geperste?|gehalveerde?|gemalen|ongezouten|gezouten|biologische?|goede|losse|wat|beetje|scheutje|snufje|handje(?:vol)?)\b"
)
DELEN = re.compile(r"\s*(blaadjes?|bladeren|takjes?|teentjes?|tenen|teen)$")
BREUKEN = {"½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.33, "⅔": 0.67}
GETAL = r"\d+(?:[.,]\d+)?"


def _stam(naam: str) -> str:
    """Grove vorm waarin enkelvoud en meervoud gelijk zijn: tomaat en tomaten, wortel en wortels."""
    naam = re.sub(r"(?:en|'?s)$", "", naam)
    naam = re.sub(r"([aeou])\1(?=[^aeiou]$)", r"\1", naam)
    return re.sub(r"([^aeiou])\1$", r"\1", naam)


class Productnamen:
    """De namen uit frontend/producten.js."""

    def __init__(self, pad: Path) -> None:
        tekst = pad.read_text(encoding="utf-8")
        afdelingen = json.loads(tekst[tekst.index("=") + 1 : tekst.rindex("];") + 1])
        self._namen: dict[str, str] = {}
        self._stammen: dict[str, str] = {}
        for afdeling in afdelingen:
            for tekst in [g[1] for g in afdeling[2]] + afdeling[3:4]:
                for groep in filter(None, tekst.split(";")):
                    for naam in groep.split(" ", 1)[1].split(","):
                        self._namen.setdefault(naam.lower(), naam)
                        self._stammen.setdefault(_stam(naam.lower()), naam)

    def _zoek(self, naam: str) -> str | None:
        return self._namen.get(naam) or self._stammen.get(_stam(naam))

    def herken(self, naam: str) -> str:
        """Geef de naam uit de productenlijst, of de oorspronkelijke naam als er geen zekere treffer is."""
        q = " ".join(naam.lower().split())
        if gevonden := self._zoek(q):
            return gevonden if q not in self._namen else naam
        kaal = " ".join(VULLING.sub(" ", re.sub(r"\([^)]*\)|,.*$", " ", q)).split())
        kort = DELEN.sub("", kaal)
        for poging in (f"{kort} vers", kort, kaal) if re.search(r"\bverse?\b", q) or kort != kaal else (kaal,):
            if poging.strip() and (gevonden := self._zoek(poging)):
                return gevonden
        return naam


def hoeveelheid(regel: str) -> str:
    """Maak er één getal van waarmee gerekend kan worden: '250-300 g' wordt '300 g' en '1 1/2' wordt '1,5'."""

    def _getal(n: float) -> str:
        return f"{n:.2f}".rstrip("0").rstrip(".").replace(".", ",")

    regel = re.sub(rf"^{GETAL}\s*(?:-|–|—|tot|à)\s*(?={GETAL}(?:\s|[a-z]))", "", regel.strip())
    if m := re.match(r"^(\d+)?\s*([½¼¾⅓⅔])\s*(.*)$", regel):
        return f"{_getal(int(m[1] or 0) + BREUKEN[m[2]])} {m[3]}"
    if (m := re.match(r"^(?:(\d+)\s+)?(\d+)/([1-9]\d*)\s*(.*)$", regel)) is not None:
        return f"{_getal(int(m[1] or 0) + int(m[2]) / int(m[3]))} {m[4]}"
    return regel
