# Boodschappen voor Home Assistant

Boodschappenlijst, recepten, weekplanning, bakjes in de vriezer en kooktimers in één pagina, voor telefoon en wandtablet. Nederlandstalig.

- **Lijst**: ongeveer 1.600 producten op afdeling, voortgang tijdens het winkelen, favorieten die vanzelf ontstaan, eigen looproute en vaste voorraad.
- **Gerechten**: ingrediënten omgerekend naar het aantal personen, bereiding en timers per onderdeel.
- **Planning**: weekmenu dat laat zien wat je nog in een bakje hebt.
- **Bakjes**: genummerde bakjes met gerecht, plek en datum.
- **Kooktimers**: vijf tegelijk, blijven lopen na een herstart.
- **Assist**: vaste Nederlandse zinnen zonder AI, en hulpmiddelen voor een AI-assistent.

## Installeren

Nodig: Home Assistant 2026.12 of nieuwer.

1. Ga naar **Instellingen > Marketplace**, voeg de link van deze repository toe als integratie en installeer hem.
2. Herstart Home Assistant.
3. Ga naar **Instellingen > Apparaten & diensten > Integratie toevoegen** en kies **Boodschappen**.
4. Vul het formulier in. Er verschijnt een pagina **Boodschappen** in de zijbalk.

Met de hand kan ook: kopieer `custom_components/boodschappen` naar de map `custom_components` in je configuratiemap en ga verder bij stap 2.

## Instellingen

| Instelling | Uitleg |
|---|---|
| Bestaande boodschappenlijst | Home Assistant heeft er vaak al een; die wordt voorgesteld. Leeg laten geeft een nieuwe lijst. |
| Aantal bakjes | Standaard 15. |
| Herinnering bij de winkel op | Deze telefoons krijgen de lijst zodra ze een minuut in een zone zijn waarvan de naam met `Winkel` begint, bijvoorbeeld `Winkel Centrum`. De app heeft daarvoor altijd toegang tot je locatie nodig. |
| Nederlandse zinnen | Bijvoorbeeld "wat eten we vandaag" of "bakje 3 is leeg". |
| Zijbalk | Zet de pagina in de zijbalk. |

## Op een eigen dashboard

De kaarten werken ook los, bijvoorbeeld op een wandtablet. Ze vinden hun entiteiten zelf.

```yaml
type: custom:boodschappen-card
terug: /dashboard-tablet/0   # optioneel: huisje dat teruggaat naar je dashboard
```

```yaml
type: custom:kooktimers-card
```

Vanaf een ander dashboard kun je ook naar de pagina zelf linken: `/boodschappen?terug=/dashboard-tablet/0`. Het huisje brengt je dan terug. Zet er `#planning`, `#gerechten` of `#bakjes` achter om dat tabblad te openen.

Gebruik voor `boodschappen-card` een weergave van het type *paneel (één kaart)*.

## Gegevens

Alles staat lokaal in `.storage/boodschappen.data` en gaat mee in de back-up van Home Assistant. Elke server heeft eigen gegevens. Een update blijft ervan af, en als je de integratie verwijdert blijft het bestand staan.

- **Bestaande lijsten overnemen**: actie `boodschappen.overnemen`. Kopieert; het origineel blijft staan.
- **Gerechten naar een andere server**: voer `boodschappen.gerechten_exporteren` uit bij *Ontwikkelhulpmiddelen > Acties*, kopieer het resultaat en plak de regels onder `gerechten` in `boodschappen.gerechten_importeren` op de andere server.

Gebruik je een AI-assistent, neem dan de tekst uit [docs/ai-instructie.md](docs/ai-instructie.md) over in de instructies.

## Automatiseren

Als een kooktimer afloopt, komt er een gebeurtenis `boodschappen_kooktimer_klaar` met `naam` en `nummer`.
