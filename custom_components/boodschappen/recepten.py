"""Rekenen met recepten en boodschappenregels. Zelfde regels als de kaart (frontend/kaart.js)."""

import math
import re
from typing import Any, NamedTuple

EENHEDEN = "kilogram|kilo|kg|milliliter|ml|centiliter|cl|deciliter|dl|liter|l|gram|gr|g|eetlepels|eetlepel|el|theelepels|theelepel|tl|stuks|stuk|blikken|blikjes|blikje|blik|pakken|pakjes|pakje|pak|zakken|zakjes|zakje|zak|flessen|fles|potten|potjes|potje|pot|bossen|bosje|bos|tenen|teentjes|teentje|teen|plakken|plakjes|plakje|plak|kratten|krat|dozen|doos|bakjes|bakje|bak"
REGEL = re.compile(rf"^([0-9]+(?:[.,][0-9]+)?)(?: *({EENHEDEN}) +| +)(.+)$", re.IGNORECASE)
NORM = {
    "kilogram": "kg", "kilo": "kg", "milliliter": "ml", "centiliter": "cl", "deciliter": "dl", "liter": "l",
    "gram": "g", "gr": "g", "eetlepels": "el", "eetlepel": "el", "theelepels": "tl", "theelepel": "tl",
    "stuks": "", "stuk": "", "blikken": "blik", "blikjes": "blik", "blikje": "blik", "pakken": "pak",
    "pakjes": "pak", "pakje": "pak", "zakken": "zak", "zakjes": "zak", "zakje": "zak", "flessen": "fles",
    "potten": "pot", "potjes": "pot", "potje": "pot", "bossen": "bos", "bosje": "bos", "tenen": "teen",
    "teentjes": "teen", "teentje": "teen", "plakken": "plak", "plakjes": "plak", "plakje": "plak",
    "kratten": "krat", "dozen": "doos", "bakjes": "bak", "bakje": "bak",
}  # fmt: skip
MEERVOUD = {"teen": "tenen", "plak": "plakken", "fles": "flessen", "krat": "kratten", "doos": "dozen", "bak": "bakken"}
BASIS = {"kg": ("g", 1000), "l": ("ml", 1000), "dl": ("ml", 100), "cl": ("ml", 10)}


class Product(NamedTuple):
    """Een regel als hoeveelheid, eenheid en naam."""

    n: float | None
    e: str
    naam: str


def ontleed(tekst: str) -> Product:
    """'2 kg uien' wordt (2000, 'g', 'uien')."""
    tekst = tekst.strip()
    if not (m := REGEL.match(tekst)):
        return Product(None, "", tekst)
    n = float(m[1].replace(",", "."))
    e = (m[2] or "").lower()
    e = NORM.get(e, e)
    if e in BASIS:
        e, factor = BASIS[e]
        n *= factor
    return Product(n, e, m[3].strip())


def splits(regel: str) -> tuple[str, str]:
    """Knip een regel in de hoeveelheid zoals die er staat en de naam."""
    regel = regel.strip()
    if m := REGEL.match(regel):
        return regel[: m.start(3)], m[3]
    return "", regel


def schrijf(p: Product) -> str:
    """Maak er weer een nette regel van, afgerond op iets wat je kunt kopen."""
    if p.n is None:
        return p.naam
    v, e = p.n, p.e
    if e in ("g", "ml"):
        v = math.floor(v / 5 + 0.501) * 5 if v >= 50 else max(1, math.floor(v + 0.5))
        if v >= 1000:
            v, e = math.floor(v / 10 + 0.5) / 100, "kg" if e == "g" else "l"
    elif e in ("el", "tl"):
        v = max(0.5, math.ceil(v * 2 - 0.01) / 2)
    else:
        v = max(1, math.ceil(v - 0.01))
    if v > 1:
        e = MEERVOUD.get(e, e)
    getal = str(int(v)) if v == int(v) else str(v).replace(".", ",")
    return " ".join(x for x in (getal, e, p.naam) if x)


def zelfde(a: str, b: str) -> bool:
    """Zelfde product, ook in enkelvoud of meervoud."""
    a, b = a.lower().strip(), b.lower().strip()
    return a == b or a in (b + "en", b + "s") or b in (a + "en", a + "s")


def lees_recept(tekst: str | None) -> tuple[int, list[str]]:
    """Geef het aantal personen en de ingrediënten uit de omschrijving van een gerecht."""
    deel = re.split(r"^\s*(?:Bereiding|Timers|Info):?\s*$", tekst or "", maxsplit=1, flags=re.IGNORECASE | re.MULTILINE)[0]
    regels = [r.strip() for r in deel.splitlines() if r.strip()]
    if regels and (m := re.match(r"([0-9]+) *(?:personen|persoon|pers)", regels[0], re.IGNORECASE)):
        return max(1, int(m[1])), regels[1:]
    return 4, regels


INFO = re.compile(r"^\s*Info:?\s*$", re.IGNORECASE | re.MULTILINE)
INFO_VELDEN = ("Foto", "Sterren", "Gegeten", "Bron")


def lees_info(tekst: str | None) -> dict[str, str]:
    """Wat er onder 'Info:' staat: foto, sterren, laatst gegeten en bron."""
    delen = INFO.split(tekst or "", maxsplit=1)
    paren = (r.split(":", 1) for r in (delen[1] if len(delen) > 1 else "").splitlines() if ":" in r)
    return {k.strip(): v.strip() for k, v in paren if k.strip() in INFO_VELDEN and v.strip()}


def zet_info(tekst: str | None, **velden: str | None) -> str:
    """Wijzig velden onder 'Info:' en laat de rest van het recept staan. None haalt een veld weg."""
    info = {**lees_info(tekst), **velden}
    recept = INFO.split(tekst or "", maxsplit=1)[0].rstrip()
    regels = [f"{k}: {info[k]}" for k in INFO_VELDEN if info.get(k)]
    return recept + ("\n\nInfo:\n" + "\n".join(regels) if regels else "")


def maak_plan(
    op_lijst: list[dict[str, Any]], tekst: str | None, personen: float | None, overslaan: list[str]
) -> list[dict[str, Any]]:
    """Bepaal wat er op de lijst bij moet. Elk resultaat heeft tekst en, als de regel al bestaat, uid."""
    basis, ingredienten = lees_recept(tekst)
    factor = (personen or basis) / basis
    bestaand = [{"uid": i["uid"], "p": ontleed(i["summary"]), "gewijzigd": False} for i in op_lijst]
    for regel in ingredienten:
        p = ontleed(regel)
        if any(regel.lower() == o.lower().strip() or zelfde(o, p.naam) for o in overslaan):
            continue
        p = p._replace(n=p.n * factor if p.n is not None else None)
        zelfden = [b for b in bestaand if zelfde(b["p"].naam, p.naam)]
        b = next((b for b in zelfden if b["p"].e == p.e), None) or next(
            (b for b in zelfden if p.n is None or b["p"].n is None), None
        )
        if b is None:
            bestaand.append({"uid": None, "p": p, "gewijzigd": True})
        elif p.n is None:
            b["genoemd"] = True
        else:
            oud = b["p"]
            n = p.n + (oud.n or 0) if oud.n is not None or not p.e else p.n
            b.update(p=Product(n, p.e, oud.naam), gewijzigd=True)
    return [
        {"uid": b["uid"], "tekst": schrijf(b["p"]), "wijzig": b["gewijzigd"]}
        for b in bestaand
        if b["gewijzigd"] or b.get("genoemd")
    ]
