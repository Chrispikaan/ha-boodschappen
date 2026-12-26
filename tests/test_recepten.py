"""Test van het rekenwerk, zonder Home Assistant: python3 -m pytest tests"""

import importlib.util
from pathlib import Path

PAD = Path(__file__).parents[1] / "custom_components/boodschappen/recepten.py"
spec = importlib.util.spec_from_file_location("recepten", PAD)
recepten = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recepten)


def plan(lijst, tekst, personen=None, overslaan=()):
    items = [{"uid": str(i), "summary": s} for i, s in enumerate(lijst)]
    return [p["tekst"] for p in recepten.maak_plan(items, tekst, personen, list(overslaan))]


def test_omrekenen():
    assert plan([], "4 personen\n500 g gehakt\n2 uien\n800 ml melk", 2) == ["250 g gehakt", "1 uien", "400 ml melk"]


def test_optellen_en_voorraad():
    tekst = "4 personen\n400 g bloem\n4 eieren\nzout\n\nBereiding:\nMeng alles."
    assert plan(["700 g bloem"], tekst, 4, ["Zout"]) == ["1,1 kg bloem", "4 eieren"]


def test_zelfde_ingredient_twee_keer():
    assert plan([], "2 uien\n3 uien") == ["5 uien"]


PAD2 = PAD.with_name("productnamen.py")
spec2 = importlib.util.spec_from_file_location("productnamen", PAD2)
productnamen = importlib.util.module_from_spec(spec2)
spec2.loader.exec_module(productnamen)
NAMEN = productnamen.Productnamen(PAD.parent / "frontend/producten.js")


def test_productnamen():
    for invoer, verwacht in {
        "verse basilicumblaadjes": "basilicum vers",
        "extra vergine olijfolie": "olijfolie",
        "geraspte Parmezaanse kaas": "parmezaanse kaas",
        "geraspte kaas": "geraspte kaas",
        "kleine tomaatjes": "tomaatjes",
        "rode ui": "rode uien",
        "kleine courgette": "courgette",
        "gerookt paprikapoeder": "gerookt paprikapoeder",
        "Italiaanse kruiden": "Italiaanse kruiden",
        "tijmblaadjes": "tijm vers",
        "geheim ingrediënt": "geheim ingrediënt",
    }.items():
        assert NAMEN.herken(invoer) == verwacht, invoer


def test_hoeveelheid():
    for invoer, verwacht in {
        "250-300 g cherrytomaten": "300 g cherrytomaten",
        "1 – 2 tenen knoflook": "2 tenen knoflook",
        "1/2 ui": "0,5 ui",
        "1 1/2 l melk": "1,5 l melk",
        "½ citroen": "0,5 citroen",
        "400 g pasta": "400 g pasta",
        "7-up": "7-up",
    }.items():
        assert productnamen.hoeveelheid(invoer) == verwacht, invoer
