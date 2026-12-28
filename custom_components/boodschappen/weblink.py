"""Haal een recept van een website. Werkt met sites die hun recept leesbaar maken voor zoekmachines (schema.org)."""

from collections.abc import Iterator
import html
import ipaddress
import json
import re
import socket
from typing import Any
from urllib.parse import urljoin, urlsplit

import aiohttp
from aiohttp.abc import AbstractResolver, ResolveResult
from aiohttp.resolver import ThreadedResolver

MAX_BYTES = 5_000_000
DOORVERWIJZEN = 5
SCRIPT = re.compile(r"<script\b[^>]*application/ld\+json[^>]*>(.*?)</script>", re.IGNORECASE | re.DOTALL)
LINK = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)


class LinkFout(Exception):
    """Met een melding die de gebruiker kan lezen."""


def _openbaar(adres: str) -> bool:
    ip = ipaddress.ip_address(adres.split("%")[0])
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


class _OpenbareAdressen(AbstractResolver):
    """Zoek namen op, maar weiger alles in het eigen netwerk."""

    def __init__(self) -> None:
        self._echt = ThreadedResolver()

    async def resolve(self, host: str, port: int = 0, family: socket.AddressFamily = socket.AF_INET) -> list[ResolveResult]:
        gevonden = [r for r in await self._echt.resolve(host, port, family) if _openbaar(r["host"])]
        if not gevonden:
            raise OSError("geen openbaar adres")
        return gevonden

    async def close(self) -> None:
        await self._echt.close()


def controleer(url: str) -> str:
    """Alleen gewone webadressen op het internet."""
    try:
        delen = urlsplit(url)
        poort = delen.port
    except ValueError as fout:
        raise LinkFout("Dit is geen geldige link") from fout
    if delen.scheme not in ("http", "https") or not delen.hostname or poort not in (None, 80, 443):
        raise LinkFout("Dit is geen geldige link")
    try:
        openbaar = _openbaar(delen.hostname)
    except ValueError:
        return url  # een naam; die wordt bij het verbinden gecontroleerd
    if not openbaar:
        raise LinkFout("Deze link wijst naar je eigen netwerk")
    return url


async def haal(tekst: str) -> tuple[str, str]:
    """Geef de link en de inhoud van de pagina."""
    if not (m := LINK.search(tekst)):
        raise LinkFout("Plak een link die begint met https://")
    url = controleer(m[0].rstrip(").,;"))
    kop = {
        "User-Agent": "Mozilla/5.0 (compatible; HomeAssistant-Boodschappen)",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "nl,en;q=0.7",
    }
    try:
        async with aiohttp.ClientSession(
            connector=aiohttp.TCPConnector(resolver=_OpenbareAdressen()),
            timeout=aiohttp.ClientTimeout(total=20),
            headers=kop,
        ) as sessie:
            for _ in range(DOORVERWIJZEN):
                async with sessie.get(url, allow_redirects=False) as r:
                    if r.status in (301, 302, 303, 307, 308) and (naar := r.headers.get("Location")):
                        url = controleer(urljoin(url, naar))
                        continue
                    if r.status in (401, 402, 403, 429, 451):
                        raise LinkFout("Deze site laat niet toe dat het recept wordt opgehaald")
                    if r.status != 200:
                        raise LinkFout(f"De pagina is niet gevonden (code {r.status})")
                    inhoud = bytearray()
                    async for blok in r.content.iter_chunked(65536):
                        inhoud += blok
                        if len(inhoud) > MAX_BYTES:
                            raise LinkFout("Deze pagina is te groot")
                    try:
                        return url, inhoud.decode(r.charset or "utf-8", "replace")
                    except LookupError:
                        return url, inhoud.decode("utf-8", "replace")
    except (aiohttp.ClientError, TimeoutError, OSError, ValueError) as fout:
        raise LinkFout("De site is niet bereikbaar") from fout
    raise LinkFout("Deze link verwijst te vaak door")


def _schoon(tekst: Any) -> str:
    """Tekst zonder opmaak."""
    if not isinstance(tekst, (str, int, float)):
        return ""
    kaal = re.sub(r"<[^>]*>", " ", html.unescape(html.unescape(str(tekst))))
    return re.sub(r"\s+", " ", kaal).strip()


def _ingredient(tekst: Any) -> str:
    """Haal notaties weg die alleen op websites voorkomen: '1 stuk(s) ui', '2 koffielepel(s) olie'."""
    t = re.sub(r"\((?:s|en|n|jes)\)", "", _schoon(tekst))
    t = re.sub(r"\b(?:koffielepel|theelepeltje)s?\b", "tl", t)
    return re.sub(r"^\d+ hoeveelheid \(naar smaak\)\s*|\s*\(?naar smaak\)?$", "", t).strip()


def _zoek_recept(waarde: Any, diepte: int = 0) -> Iterator[dict[str, Any]]:
    if diepte > 12:
        return
    if isinstance(waarde, dict):
        soort = waarde.get("@type")
        if "Recipe" in [str(s).rsplit("/", 1)[-1] for s in (soort if isinstance(soort, list) else [soort])]:
            yield waarde
        for v in waarde.values():
            yield from _zoek_recept(v, diepte + 1)
    elif isinstance(waarde, list):
        for v in waarde:
            yield from _zoek_recept(v, diepte + 1)


def _stappen(waarde: Any, diepte: int = 0) -> list[str]:
    """Stappen staan er als tekst, als lijst of verdeeld in onderdelen."""
    if diepte > 6:
        return []
    if isinstance(waarde, str):
        ruw = html.unescape(waarde)
        ruw = re.sub(r"</(?:p|li|div|h\d)>|<br\s*/?>", "\n", ruw, flags=re.IGNORECASE)
        return [s for s in map(_schoon, ruw.split("\n")) if s]
    if isinstance(waarde, list):
        return [s for v in waarde for s in _stappen(v, diepte + 1)]
    if isinstance(waarde, dict):
        if waarde.get("itemListElement"):
            return _stappen(waarde["itemListElement"], diepte + 1)
        return _stappen(waarde.get("text") or waarde.get("name") or "", diepte + 1)
    return []


def _personen(waarde: Any) -> int | None:
    for v in waarde if isinstance(waarde, list) else [waarde]:
        if (m := re.search(r"\d+", _schoon(v))) and 1 <= int(m[0]) <= 50:
            return int(m[0])
    return None


def lees_pagina(pagina: str) -> dict[str, Any]:
    """Zoek het recept in de pagina."""
    beste: dict[str, Any] | None = None
    for script in SCRIPT.findall(pagina):
        kaal = re.sub(r"^\s*(?:<!--|//<!\[CDATA\[|<!\[CDATA\[)|(?:-->|//\]\]>|\]\]>)\s*$", "", script.strip()).rstrip("; \n")
        try:
            data = json.loads(kaal, strict=False)
        except (ValueError, RecursionError):
            continue
        for r in _zoek_recept(data):
            ingredienten = r.get("recipeIngredient") or r.get("ingredients") or []
            if isinstance(ingredienten, str):
                ingredienten = re.split(r"\n|<br\s*/?>", ingredienten)
            uit = {
                "naam": _schoon(r.get("name"))[:100],
                "personen": _personen(r.get("recipeYield")),
                "ingredienten": [t for t in map(_ingredient, ingredienten if isinstance(ingredienten, list) else []) if t][:80],
                "bereiding": _stappen(r.get("recipeInstructions"))[:60],
            }
            if uit["naam"] and uit["ingredienten"] and (not beste or len(uit["ingredienten"]) > len(beste["ingredienten"])):
                beste = uit
    if not beste:
        raise LinkFout("Op deze pagina staat geen recept dat automatisch te lezen is")
    return beste
