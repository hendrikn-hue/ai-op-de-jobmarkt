# AI op de Jobmarkt: podcastsite

Statische website voor de dagelijkse podcast "AI op de Jobmarkt", gehost op GitHub Pages:
https://hendrikn-hue.github.io/ai-op-de-jobmarkt/

Er is geen build-stap voor de site: GitHub Pages serveert de bestanden op `main` rechtstreeks. De opmaak is gemaakt met Tailwind CSS; het resultaat (`assets/site.css`) staat mee in de repository.

### De opmaak wijzigen

Pas de Tailwind-klassen in de html-bestanden aan, of `assets/tailwind.css`, en bouw daarna `assets/site.css` opnieuw:

```sh
npm install     # eenmalig
npm run css
```

Zet `assets/site.css` mee in de commit. Zonder die stap verschijnt een nieuwe klasse niet op de site.

## Hoe de site werkt

| Bestand | Wat het is |
|---|---|
| `index.html` | De startpagina. Rustige "technische" stijl: gebroken wit, inktzwart, dunne lijnen, monospace labels en één groen accent (Geist en Geist Mono). Weekrijen met vijf tegels (ma–vr), een speler en de verhalen van de gekozen aflevering. |
| `assets/site.css` | De opmaak die de site laadt, gebouwd met Tailwind CSS uit `assets/tailwind.css`. Niet met de hand aanpassen. Onder 760 px breed worden de tegels een compacte rij van vijf (gsm). |
| `assets/tailwind.css` | Bron van de opmaak: kleuren en lettertypes (`@theme`) en de klassen die de js-bestanden gebruiken. |
| `assets/golf.svg` | Pixel-geluidsgolf in de kop van de startpagina. |
| `package.json` | Alleen voor het opnieuw bouwen van de opmaak; de site zelf heeft geen build nodig. |
| `assets/app.js` | Leest `episodes.json`, tekent "Deze week", "Vorige week" en "Eerder", en stuurt de speler (afspelen, spoelen, snelheid, bediening op het vergrendelscherm). |
| `episodes.json` | De lijst van afleveringen die online staan, nieuwste eerst. Wordt door het script geschreven, niet met de hand. |
| `episodes/JJJJ-MM-DD.mp3` | De verkleinde audio, één bestand per werkdag. |
| `feed.xml` | RSS-feed voor podcastapps (Apple Podcasts, Pocket Casts, Overcast…). Wordt door het script geschreven. |
| `site.json` | Instellingen: titel, beschrijving, adres van de site, hoeveel afleveringen online blijven, bitrate. |
| `scripts/add_episode.py` | Voegt een aflevering toe, verkleint de mp3, ruimt oude afleveringen op en bouwt de feed opnieuw. |
| `scripts/make_audio.sh` | Zet het script van een aflevering om in audio met de Vlaamse stem Dena (edge-tts), met piper als terugvalstem. |
| `TAAK.md` | De volledige instructies voor de geplande taak die elke werkdag een aflevering maakt en publiceert. |
| `assets/cover.jpg` | Hoes van 1400×1400 voor de feed en podcastapps. |
| `.nojekyll` | Zorgt dat GitHub Pages de bestanden ongewijzigd serveert. |
| `eigen.html` + `assets/eigen.js` | Pagina "Extra afleveringen": de podcasts die Hendrik zelf uploadt. Los van de dagelijkse afleveringen. |
| `eigen.json`, `eigen/` | Lijst en mp3's van de extra afleveringen. Worden door de beheerpagina geschreven, niet met de hand en niet door de geplande taak. |
| `beheer.html` + `assets/beheer.js` | Beheerpagina achter een login: extra afleveringen toevoegen en verwijderen, paswoord wijzigen. |
| `beheer-config.json` | E-mailadres van de login, zout en de met het paswoord versleutelde GitHub-sleutel. Bevat nooit het paswoord zelf. |
| `assets/eigen-regels.js` | Gedeelde regel: een extra aflevering staat online vanaf haar datum tot tien dagen later. |

Een link naar één aflevering is `https://hendrikn-hue.github.io/ai-op-de-jobmarkt/#2026-12-18`.

### Grootte en opruimen

GitHub Pages laat maximaal 1 GB toe. Daarom:

- verkleint het script elke mp3 naar mono, 22,05 kHz, 40 kbps (een aflevering van 7 minuten wordt ongeveer 2 MB in plaats van 5 MB);
- blijven alleen de recentste `keep_episodes` afleveringen online (nu 20, dus vier werkweken, samen ongeveer 40 MB). Oudere mp3's worden gewist uit de map en uit `episodes.json` en `feed.xml`.

Let op: een gewist bestand blijft in de git-geschiedenis staan. De site zelf blijft klein, maar de repository groeit met ongeveer 2 MB per aflevering (zo'n 500 MB per jaar). Wordt de repository te groot, dan kan de geschiedenis van `main` opnieuw beginnen vanaf de huidige stand (een nieuwe wees-branch met alleen de huidige bestanden). Doe dat alleen na akkoord van Hendrik.

## Een aflevering toevoegen

Nodig: `python3`, `ffmpeg` en `ffprobe`.

1. Maak een metadatabestand, bijvoorbeeld `/tmp/2026-12-21.json` (niet in de repository):

   ```json
   {
     "date": "2026-12-21",
     "title": "Korte kop van de aflevering",
     "stories": [
       {"t": "Kop van het eerste verhaal", "src": "Naam van de bron"},
       {"t": "Kop van het tweede verhaal", "src": "Naam van de bron"}
     ]
   }
   ```

   - `date`: de publicatiedatum, `JJJJ-MM-DD`. Eén aflevering per datum; dezelfde datum opnieuw toevoegen vervangt de oude.
   - `title`: één korte zin over het belangrijkste verhaal (staat op de tegel en in de feed).
   - `stories`: de verhalen in de volgorde van de aflevering, elk met een korte kop (`t`) en de bron (`src`). Dezelfde verhalen als in het logboek van die dag.

2. Draai vanuit de map van de repository:

   ```sh
   python3 scripts/add_episode.py /pad/naar/aflevering.mp3 /tmp/2026-12-21.json
   ```

   Het script verkleint de mp3 naar `episodes/2026-12-21.mp3`, werkt `episodes.json` bij, wist afleveringen die buiten de laatste 20 vallen en schrijft `feed.xml` opnieuw.

3. Zet alles op `main`:

   ```sh
   git add -A episodes episodes.json feed.xml
   git commit -m "Aflevering 2026-12-21"
   git push origin main
   ```

   GitHub Pages zet de nieuwe versie binnen een paar minuten online.

Alleen de feed opnieuw bouwen (bijvoorbeeld na een wijziging in `site.json`): `python3 scripts/add_episode.py --rebuild`.

## De geplande taak

Een geplande taak maakt elke werkdag de aflevering en zet ze op `main`, volgens `TAAK.md`. Rond 8 uur 's ochtends (Brusselse tijd); van 24 december 2026 tot en met 3 januari 2027 rond 11 uur. Wie de werkwijze wil wijzigen, past `TAAK.md` aan.

## Extra afleveringen en beheerpagina

Los van de dagelijkse podcast kan Hendrik zelf afleveringen toevoegen via `beheer.html`. Die verschijnen op `eigen.html`.

- Er is geen server. Aanmelden gebeurt in de browser: uit het paswoord wordt met PBKDF2 (SHA-256, 600 000 rondes) een AES-GCM-sleutel afgeleid. Die ontsleutelt een controleblok en de GitHub-sleutel uit `beheer-config.json`. Met die GitHub-sleutel (fine-grained token, alleen deze repository, Contents: Read and write) schrijft de pagina via de GitHub API naar `eigen/` en `eigen.json` op `main`.
- Limieten: mp3, hoogstens 20 MB en 30 minuten.
- Een aflevering staat online vanaf haar datum en verdwijnt tien dagen later van de pagina. Bij elke aanmelding wist de beheerpagina verlopen afleveringen en hun mp3's ook uit de repository.
- De geplande taak raakt `eigen/`, `eigen.json` en `beheer-config.json` niet aan, en de beheerpagina raakt de dagelijkse bestanden niet aan.

## Afspraken

- Schrijf `episodes.json` en `feed.xml` niet met de hand; gebruik het script.
- Zet de originele, grote mp3 nooit in de repository; alleen de verkleinde versie uit het script.
- De site is in het Nederlands (Vlaams taalgebruik: "job", "aanwerving").
- Verander de geplande taak die de podcast maakt niet zonder dat Hendrik erom vraagt.
- Test lokaal met `python3 -m http.server` in de map van de repository en open `http://localhost:8000`.
