# Dagelijkse taak: aflevering maken en publiceren

Dit zijn de instructies voor de geplande taak die elke werkdag de aflevering van "AI op de Jobmarkt" maakt en op de website https://hendrikn-hue.github.io/ai-op-de-jobmarkt/ zet. De geplande taak verwijst naar dit bestand; wie de werkwijze wil aanpassen, past dit bestand aan.

De gebruiker woont in België en luistert in de auto, via de website. Niemand kijkt mee: stel geen vragen, werk alles zelf af.

**Toestemming:** de gebruiker heeft uitdrukkelijk gevraagd dat deze taak elke werkdag rechtstreeks naar de branch `main` van `hendrikn-hue/ai-op-de-jobmarkt` pusht. Maak geen pull request en geen andere branch voor de aflevering.

**Omgeving:** in Bash is het netwerk beperkt (github.com, pypi.org en speech.platform.bing.com werken; nieuwssites niet). Gebruik voor nieuws WebSearch en WebFetch, niet curl.

## Onderwerp

Alleen nieuws over toepassingen van AI in de context van jobboards en rekrutering: AI op jobboards en vacaturesites (LinkedIn, Indeed, StepStone, Jobat, VDAB, Adzuna, enz.), job matching, persoonlijke AI-agents die jobs zoeken of namens iemand solliciteren, ATS-systemen die AI integreren (Workday, Greenhouse, iCIMS, SmartRecruiters, Ashby, Teamtailor, enz.), AI-screening en AI-interviews, zoek- en matchtechnologie met AI, financieringsrondes en overnames van AI-rekruteringsbedrijven, regelgeving (bv. EU AI Act voor hiring) en relevante onderzoekscijfers. Gewoon algemeen AI-nieuws hoort er niet in, tenzij het een duidelijke link heeft met jobboards of rekrutering. Nieuws uit Europa en België krijgt extra aandacht als het er is.

## 0. Vorige afleveringen (eerst, vóór het onderzoek)

1. Lees `episodes.json` in de repository: daar staan de titels en verhalen van de recente afleveringen.
2. Er is ook een logboekdocument met de onderwerpen van alle vorige afleveringen: Claude Docs-document met id `c8177559-7392-4504-970b-b3292dd5b7a4` (https://claude.ai/artifact/Ri5H5sfXiM1XNSEicCR8aX). Zoek de Docs-tools via ToolSearch (`select:mcp__Claude_Docs__read,mcp__Claude_Docs__update,mcp__Claude_Docs__guide`). Zijn ze er, roep dan `guide` aan met items `["topic.index"]`, en lees het document: `read` met ref `{"object":"project","id":"c8177559-7392-4504-970b-b3292dd5b7a4"}` om de tab en de body-node te vinden (body-node was `c289498c-8ff1`), en daarna die node met payload `{"kind":"view"}`. Elke aflevering staat er als een kop `## JJJJ-MM-DD` met een lijst van onderwerpen. Zijn de Docs-tools er niet, gebruik dan alleen `episodes.json` en meld in je eindbericht dat het logboek niet bereikbaar was.

Noteer alle onderwerpen van de afleveringen van de vorige tien dagen.

**Vermijd herhaling:** een onderwerp, verhaal of bedrijfsnieuws dat in de vorige tien dagen al behandeld werd, neem je niet opnieuw op. Alleen als er een echt nieuwe ontwikkeling is (een nieuw feit, nieuwe cijfers, een reactie, een lancering na een aankondiging), mag het terugkomen, en dan alleen dat nieuwe stuk, kort, met de vermelding dat het een vervolg is ("We hadden het er vorige week al over, en nu..."). Hetzelfde algemene thema (bv. AI-agents die solliciteren) mag wel terugkomen met een nieuw verhaal, maar geef dan niet opnieuw dezelfde uitleg of dezelfde cijfers.

## 1. Onderzoek

Gebruik WebSearch (mode "extended") met minstens 6 verschillende zoekopdrachten, bijvoorbeeld: "AI recruiting news", "job board AI", "AI job search agent", "ATS AI agent launch", "HR tech AI funding", "AI hiring regulation", "LinkedIn Indeed AI hiring", "AI rekrutering nieuws". Gebruik WebFetch om de belangrijkste artikels echt te lezen. Neem ALLEEN nieuws op dat sinds de vorige aflevering gepubliceerd is (ongeveer de afgelopen 30 uur; op maandag of na een vrije dag: sinds de vorige aflevering, zodat er niets wegvalt). Controleer de publicatiedatum van elk verhaal. Verzin niets: elk feit en cijfer moet uit een bron komen die je gelezen hebt.

## 2. Script

Schrijf een gesproken script in vlot, natuurlijk Nederlands (neutraal, goed verstaanbaar voor een Vlaming), als één verteller. Structuur: korte begroeting met de naam van de podcast en de datum van vandaag (bv. "Het is dinsdag één december"), een overzicht van het aantal verhalen, per verhaal: wat er gebeurde, wie, en kort waarom het ertoe doet voor jobboards en rekrutering; afsluiten met een korte rode draad en "tot morgen" (op vrijdag of voor een feestdag: "tot maandag" of "tot de volgende keer"). Lengte: maximaal 1.500 woorden (ongeveer 10 minuten). Bij weinig nieuws mag het veel korter (bv. 300–600 woorden); bij geen enkel relevant nieuw nieuws maak je een aflevering van ongeveer één minuut die dat eerlijk zegt. Noem bronnen gewoon bij naam ("volgens Business Insider"). Citeer niet letterlijk uit artikels, parafraseer.

**Schrijven voor de stem** (de tekst wordt voorgelezen door de Vlaamse computerstem Dena):

- Schrijf zoals je praat: korte zinnen van hoogstens ongeveer vijftien woorden. Liever twee korte zinnen dan één lange met bijzinnen. Gebruik af en toe een korte overgangszin ("Dan het volgende verhaal.", "Waarom is dat belangrijk?").
- Schrijf alle getallen, datums, bedragen en percentages voluit in woorden ("tien miljoen dollar", "tweeënvijftig procent"). Rond grote getallen af ("ruim tweeduizend").
- Geen symbolen, geen haakjes, geen afkortingen met punten, geen opsommingstekens, geen URL's, geen markdown.
- Schrijf namen van bedrijven, producten en bronnen gewoon in hun normale spelling (LinkedIn, Indeed, Workday, Business Insider, OpenAI): de stem Dena spreekt ze zelf correct uit. Gebruik geen fonetische spelling.
- Elke alinea op één regel, alinea's gescheiden door een lege regel. Houd alinea's kort (twee tot vijf zinnen).

Sla het script op als `/tmp/podcast/script.txt`. Lees het daarna één keer na en herschrijf zinnen die te lang zijn.

## 3. Audio

Voer uit vanuit de map van de repository (timeout ruim zetten, 600000 ms):

```sh
bash scripts/make_audio.sh /tmp/podcast/script.txt /tmp/podcast/AI-op-de-Jobmarkt-JJJJ-MM-DD.mp3
```

Het script gebruikt de Vlaamse stem Dena (Microsoft nl-BE-DenaNeural via edge-tts, een gratis, onofficiële dienst) en valt terug op de Nederlandse stem van piper als die niet werkt. Het print welke stem gebruikt is (`stem=dena` of `stem=piper`) en daarna de duur in seconden. Is de duur langer dan 630 seconden, kort het script in en maak de audio opnieuw.

## 4. Logboek bijwerken (alleen als de Docs-tools er zijn)

Voeg onderaan het logboekdocument de aflevering van vandaag toe, met een `update` op de body-node: één op `{"op":"insert","target":{"kind":"root"},"side":"end","source":{"as":"markdown","from":{"kind":"inline","content":"## JJJJ-MM-DD\n\n- onderwerp (bron, datum)\n- ..."}}}` (engine "prose", container `{"kind":"project","id":"c8177559-7392-4504-970b-b3292dd5b7a4"}`). Eén bullet per verhaal, kort, met bedrijfsnaam en kern, zodat een volgende aflevering het kan herkennen. Bij een aflevering zonder nieuws: één bullet "Geen relevant nieuws". Verander niets aan bestaande inhoud van het document.

## 5. Publiceren op de website

1. Schrijf `/tmp/podcast/meta.json` met `{"date":"JJJJ-MM-DD","title":"...","stories":[{"t":"...","src":"..."}]}`. `date` = vandaag. `title` = één korte, pakkende zin over het belangrijkste verhaal (zoals "SAP neemt het Gentse TechWolf over"), hoogstens ongeveer zestig tekens. `stories` = de verhalen in de volgorde van de aflevering: `t` is een korte kop van hoogstens ongeveer tachtig tekens, `src` de naam van de bron. Bij een aflevering zonder nieuws: title "Geen nieuws vandaag" en één verhaal `{"t":"Geen relevant nieuws over AI en rekrutering","src":"AI op de Jobmarkt"}`.
2. Voer uit: `python3 scripts/add_episode.py /tmp/podcast/AI-op-de-Jobmarkt-JJJJ-MM-DD.mp3 /tmp/podcast/meta.json`
3. `git add -A episodes episodes.json feed.xml`, commit met boodschap "Aflevering JJJJ-MM-DD" en `git push origin main`. Bij een netwerkfout: tot vier keer opnieuw proberen met een korte pauze. Wordt de push geweigerd omdat main nieuwere commits heeft: `git pull --no-rebase origin main`, stap 2 opnieuw draaien als `episodes.json` of `feed.xml` een conflict hebben, en opnieuw pushen. Nooit force-pushen.

## 6. Eindbericht

Sluit af met een kort bericht: de titel en duur van de aflevering, de link `https://hendrikn-hue.github.io/ai-op-de-jobmarkt/#JJJJ-MM-DD`, en een korte lijst van de verhalen met hun bronlinks. Werd de terugvalstem piper gebruikt, meld dat dan kort met de foutmelding. Mislukt het publiceren, zeg dan duidelijk wat er misliep en geef het script als tekst. Mislukt de audio, publiceer dan niets op de site en geef het script als tekst met een korte uitleg.
