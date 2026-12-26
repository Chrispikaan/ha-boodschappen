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
