"""Tests van bakjes, terugkerende boodschappen, info bij gerechten en recepten van websites."""

import datetime as dt
import importlib.util
import json
from pathlib import Path
import sys
import types

import pytest

MAP = Path(__file__).parents[1] / "custom_components/boodschappen"
sys.modules.setdefault("bs", types.ModuleType("bs")).__path__ = [str(MAP)]


def laad(naam):
    spec = importlib.util.spec_from_file_location(f"bs.{naam}", MAP / f"{naam}.py")
    module = sys.modules[f"bs.{naam}"] = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


bakjes, herhaal, recepten, weblink = (laad(n) for n in ("bakjes", "herhaal", "recepten", "weblink"))
D = dt.date


def test_bakjes():
    b = bakjes.lees_bakje({"uid": "a", "summary": "Bakje 3: Chili (vriezer, 30-11-2026)"})
    assert (b.nr, b.naam, b.plek, b.tot) == (3, "Chili", "vriezer", D(2027, 2, 28))
    assert bakjes.schrijf_bakje(3, "Chili", "vriezer", D(2026, 11, 30)) == "Bakje 3: Chili (vriezer, 30-11-2026)"
    assert bakjes.lees_bakje({"uid": "a", "summary": "Bakje 4: Soep"}).sinds is None
    assert bakjes.lees_bakje({"uid": "a", "summary": "melk"}) is None


def test_verdeel():
    b = [
        bakjes.lees_bakje({"uid": str(i), "summary": s})
        for i, s in enumerate(["Bakje 1: Chili (vriezer, 20-12-2026)", "Bakje 2: Chili (koelkast, 27-12-2026)"])
    ]
    menu = [{"naam": "chili", "start": f"2026-12-{d}", "tekst": t} for d, t in ((29, None), (28, None), (30, None))]
    assert [(d.day, x.nr) for d, x in bakjes.verdeel(menu, b, D(2026, 12, 28))] == [(28, 2), (29, 1)]
    menu[1]["tekst"] = "Personen: 2\nVers koken"
    assert [(d.day, x.nr) for d, x in bakjes.verdeel(menu, b, D(2026, 12, 28))] == [(29, 2), (30, 1)]


def test_herhaal():
    tekst = "2 l melk: 1w 2026-12-14\nwc-papier: 1m31 2027-01-31\nrommel\nzout: 3m 2026-12-28"
    nodig, nieuw = herhaal.verwerk(tekst, D(2026, 12, 28))
    assert nodig == ["2 l melk", "zout"]
    assert nieuw.splitlines() == ["2 l melk: 1w 2027-01-04", "wc-papier: 1m31 2027-01-31", "rommel", "zout: 3m28 2027-03-28"]
    _, nieuw = herhaal.verwerk(nieuw, D(2027, 1, 31))
    assert "wc-papier: 1m31 2027-02-28" in nieuw
    assert "wc-papier: 1m31 2027-03-31" in herhaal.verwerk(nieuw, D(2027, 2, 28))[1]
    assert herhaal.lees("x: 0d 2026-12-28") is None and herhaal.lees("x: 1d 2026-13-28") is None


def test_info():
    recept = "4 personen\n2 uien\n\nBereiding:\nBak.\n\nTimers:\nBak: 5 min"
    t = recepten.zet_info(recept + "\n\nInfo:\nSterren: 4", Foto="x.jpg")
    t = recepten.zet_info(t, Gegeten="2026-12-28", Bron="https://a.nl/x:y")
    assert recepten.lees_info(t) == {"Foto": "x.jpg", "Gegeten": "2026-12-28", "Bron": "https://a.nl/x:y"}
    assert recepten.lees_recept(t) == (4, ["2 uien"])
    assert recepten.zet_info(t, Foto=None, Gegeten=None, Bron=None) == recept
    assert recepten.lees_recept("4 personen\n2 uien\n\nInfo:\nSterren: 3") == (4, ["2 uien"])


def pagina(data):
    return f'<html><script type="application/ld+json">{json.dumps(data)}</script></html>'


def test_recept_van_website():
    r = weblink.lees_pagina(pagina({"@graph": [{"@type": "WebPage"}, {
        "@type": ["Recipe", "Thing"], "name": "Pasta &amp; pesto", "recipeYield": ["4", "4 personen"],
        "recipeIngredient": ["500 g  pasta", "<b>1</b> ui"],
        "recipeInstructions": [{"@type": "HowToSection", "name": "Saus", "itemListElement": [
            {"@type": "HowToStep", "text": "Snijd de ui."}, {"@type": "HowToStep", "text": "Bak &eacute;n roer."}]}],
    }]}))
    assert r == {"naam": "Pasta & pesto", "personen": 4, "ingredienten": ["500 g pasta", "1 ui"],
                 "bereiding": ["Snijd de ui.", "Bak én roer."]}
    r = weblink.lees_pagina(pagina({"@type": "Recipe", "name": "Soep", "recipeIngredient": ["1 ui"], "recipeInstructions": "<p>Een</p><p>Twee</p>"}))
    assert r["bereiding"] == ["Een", "Twee"] and r["personen"] is None
    r = weblink.lees_pagina(pagina({"@type": "Recipe", "name": "x", "recipeIngredient": ["1 stuk(s) ui", "2 koffielepel(s) olie", "1 hoeveelheid (naar smaak) peper", "zout naar smaak"]}))
    assert r["ingredienten"] == ["1 stuk ui", "2 tl olie", "peper", "zout"]
    for kapot in ("<html></html>", '<script type="application/ld+json">{kapot</script>', pagina({"@type": "Recipe", "name": "x"})):
        with pytest.raises(weblink.LinkFout):
            weblink.lees_pagina(kapot)


@pytest.mark.parametrize("url", ["http://127.0.0.1/", "http://192.168.1.5/x", "http://[::1]/", "http://[::ffff:10.0.0.1]/", "ftp://a.nl/", "http://a.nl:8123/", "http://169.254.169.254/"])
def test_eigen_netwerk_geweigerd(url):
    with pytest.raises(weblink.LinkFout):
        weblink.controleer(url)
