# RekenFlow

Een Nederlandstalige hoofdrekentrainer voor desktop en iPhone. Speel een willekeurige rekensessie of herhaal de sommen die je de meeste tijd kosten. RekenFlow draait als statische website. Alle code, iconen en stijlen staan in deze map. Sessies en instellingen worden op het apparaat bewaard.

## Lokaal starten met VS Code Live Server

1. Pak het ZIP-bestand uit en open in VS Code de map waarin `index.html` staat.
2. Installeer de extensie **Live Server** van Ritwick Dey.
3. Klik met de rechtermuisknop op `index.html` en kies **Open with Live Server**.
4. Gebruik het geopende lokale adres, bijvoorbeeld `http://127.0.0.1:5500/`. Zodra onder aan het overzicht **Offline beschikbaar** staat, is de applicatie opgeslagen voor offlinegebruik.

Voor het spelen zijn een moderne browser en een statische HTTP-server voldoende. Node.js is alleen nodig om de meegeleverde tests uit te voeren. Gebruik steeds hetzelfde adres en dezelfde poort om dezelfde lokale gegevens te openen. De serviceworker vereist HTTPS of een lokaal loopbackadres. Een gewoon HTTP-adres op je thuisnetwerk biedt op de iPhone geen volledige PWA-functionaliteit. [Documentatie van Live Server](https://github.com/ritwickdey/vscode-live-server)

## Publiceren via GitHub Pages

1. Plaats de uitgepakte projectbestanden in de hoofdmap van een eigen GitHub-repository, bijvoorbeeld `RekenFlow`. Gebruik een openbare repository voor GitHub Free. Neem ook het verborgen bestand `.nojekyll` mee. Het distributiearchief zelf hoeft niet in de repository.
2. Ga naar **Settings → Pages**. Kies bij **Build and deployment → Source** de optie **Deploy from a branch**.
3. Selecteer je branch, bijvoorbeeld `main`, en **/ (root)**. Kies **Save**.
4. Open na de deployment **Visit site**. Bij een projectrepository is het adres bijvoorbeeld `https://gebruikersnaam.github.io/RekenFlow/`.
5. Controleer **Offline beschikbaar**, open de app opnieuw en speel een sessie zonder netwerkverbinding.

Alle module-, manifest- en cachepaden zijn relatief aan de projectmap. Navigatie gebruikt URL-fragmenten en werkt zonder herschrijfregels op de server. [Publicatiebron kiezen in GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Installeren op een iPhone

1. Open het HTTPS-adres van RekenFlow in Safari.
2. Open **Deel**. Afhankelijk van de Safari-indeling staat deze actie in het paginamenu.
3. Kies **Zet op beginscherm**. Via **Wijzig taken** kun je deze actie zo nodig zichtbaar maken.
4. Schakel **Open als webapp** in als deze optie wordt aangeboden en tik op **Voeg toe**.
5. Open RekenFlow vanaf het beginscherm terwijl je online bent. Wacht op **Offline beschikbaar**. Zet vervolgens de vliegtuigmodus aan en open de app opnieuw om de installatie te controleren.

Maak een reservekopie voordat je websitegegevens wist of van browser, installatie of apparaat wisselt. [Apple-handleiding voor webapps op de iPhone](https://support.apple.com/nl-nl/guide/iphone/iphea86e5236/ios)

## Spelen

- **Normale modus** begint met 120 seconden. Elke juiste som levert één punt op. De generator kiest uit de ingeschakelde bewerkingen zonder de speelgeschiedenis te raadplegen. De standaardbereiken zijn 2–100 voor optellen en aftrekken en 2–12 voor vermenigvuldigen en delen.
- **Gerichte training** opent na je eerste voltooide normale sessie als er een som binnen de actieve selectie valt. Je kunt direct achter elkaar trainen.
- Tik op het cijfertoetsenbord of gebruik het fysieke toetsenbord. Het juiste antwoord opent direct de volgende som. **Backspace** of **⌫** verwijdert één cijfer. **Delete** of **C** wist de invoer.
- Verlaat een sessie via het kruisje en bevestig je keuze. Een afgebroken sessie telt niet mee. Tijdens een onderbreking loopt de deadline door. Herladen in hetzelfde tabblad herstelt de actieve sessie en verwerkt een verstreken deadline.
- Pas onder **Instellingen** de bewerkingen, bereiken, duur, trainingsparameters en weergave aan. Waarden worden gecontroleerd voordat ze worden opgeslagen. Het zon- of maansymbool wisselt direct van thema.

## Hoe de adaptieve selectie werkt

1. De sleutel bestaat uit het eerste **getoonde** getal, de bewerking en het tweede getal. Daardoor hebben `7 × 8` en `8 × 7` elk een eigen geschiedenis.
2. Beide spelmodi meten de tijd tot het juiste antwoord met een monotone klok. Correctietijd telt mee. Bij het verstrijken van de deadline wordt de openstaande som met zijn verstreken tijd opgeslagen.
3. RekenFlow berekent per som het gemiddelde van de laatste vijf juiste voltooiingen. Eén voltooiing is standaard genoeg. Een onvoltooide meting verandert het gemiddelde niet.
4. Alle actieve bewerkingen delen één ranglijst. Na filtering op de actuele bereiken is de standaardgrootte `Math.ceil(aantalKandidaten * 0.30)`. Onopgeloste sommen komen eerst, ook als ze samen meer plaatsen innemen. De overige plaatsen gaan naar de hoogste gemiddelden. Bij gelijke tijden bepaalt de stabiele somsleutel de volgorde.
5. De app kopieert de selectie bij de start van een training. Elke ronde toont de volledige selectie in geschudde volgorde. Bij meer dan één som wordt ook een herhaling op de rondegrens voorkomen.
6. Na het opslaan gebruikt de volgende training de bijgewerkte geschiedenis. Een juiste voltooiing heft de tijdelijke voorrang op. Snellere antwoorden kunnen een som uit de selectie laten verdwijnen. Wijzigingen in de bereiken verbergen oude sommen tot ze weer binnen de instellingen vallen.

Bij delen worden deler en quotiënt gekozen. Hun product vormt het deeltal. Aftrekken kiest alleen paren met een niet-negatieve uitkomst. De normale generator trekt de bewerking met gelijke kans en probeert een herhaling binnen dezelfde bewerking te vervangen. Als die bewerking slechts één mogelijke som heeft, kiest hij bij een dreigende herhaling zo mogelijk een andere bewerking.

## Statistieken lezen

- **Persoonlijk record** op het overzicht geldt voor de normale modus met de huidige duur en actieve bereiken. Trainingsrecords houden ook rekening met percentage, venstergrootte en minimumaantal. In het scoreverloop staan de records per configuratie binnen de gekozen periode en modus.
- **Gem. reactietijd** op het overzicht is het gewogen gemiddelde over alle juiste antwoorden in je laatste vijf sessies. Een streep geeft aan dat een meting ontbreekt.
- **In één keer goed** deelt het aantal juiste antwoorden zonder foute poging door alle getoonde sommen, inclusief de laatste onvoltooide som. Een geldig begin van een antwoord telt niet als fout. Bij de eerste ongeldige invoer bewaart de app de cijferreeks en de verstreken tijd. Een aaneengesloten reeks ongeldige cijfers telt eenmaal.
- De tabel met traagste sommen gebruikt het actuele voortschrijdende gemiddelde. Kies een kolomkop om te sorteren en een som om alle metingen te openen. Het sessieresultaat toont de maximaal vijf traagste verschillende, juist beantwoorde sommen uit die sessie.
- **Bewerkingen** vergelijkt de gemiddelde reactietijd met de direct voorafgaande even lange periode. Zonder metingen in beide perioden staat er een streep bij de verandering.
- De **warmtekaart** toont maximaal 8 × 8 vakken tegelijk. Kies een ander startgetal om door een groot bereik te bewegen. De getallen in de vakken zijn seconden. Een streep betekent ongeoefend, een beletselteken betekent alleen onvoltooid en een kruis markeert een onmogelijke aftrekking. Elke geldige cel opent de som en haar metingen. Groen is sneller dan 2 s, geel loopt van 2 tot 4 s, oranje van 4 tot 7 s en rood begint bij 7 s.

## Reservekopie maken en terugzetten

1. Kies **Instellingen → Gegevens exporteren**. Bewaar het gedownloade JSON-bestand op een plek waar je later bij kunt.
2. Open op het doelapparaat **Instellingen → Reservekopie herstellen** en kies het bestand.
3. Controleer het aantal sessies in de bevestiging. Kies **Herstellen** om de huidige gegevens te vervangen.
4. Controleer je sessies en instellingen. De volledige meetgeschiedenis zit in de export. De app bouwt de afgeleide statistieken opnieuw op.

Herstellen controleert onder meer bestandsversie, bereiken, somsleutels, antwoorden, sessieverwijzingen, volgorde, tijden en scores. De vervanging gebeurt in één IndexedDB-transactie. Als de controle of de transactie mislukt, blijven je bestaande gegevens behouden. **Statistieken wissen** vraagt afzonderlijk om bevestiging en behoudt je instellingen.

## Een update uitbrengen

1. Wijzig de lokale bronbestanden. Pas bij nieuwe of verwijderde runtimebestanden ook de lijst `paths` in `service-worker.js` aan.
2. Verhoog bij iedere release de cacheversie in `service-worker.js`. Houd de bestandsnaam van de worker en het adres van de app gelijk.
3. Voer de tests uit en plaats de nieuwe bestanden op dezelfde publicatiebron.
4. Open RekenFlow online. De browser kan de nieuwe versie op de achtergrond cachen. Rond je sessie af en sluit alle RekenFlow-tabbladen en de geïnstalleerde webapp. Open RekenFlow opnieuw om de nieuwe versie te gebruiken.

De worker activeert pas nadat de vorige versie geen geopende clients meer heeft. Een mislukte installatie vervangt de werkende versie niet. Bij activatie worden alleen oude RekenFlow-caches binnen het eigen bereik opgeruimd. IndexedDB blijft behouden. Schemawijzigingen horen in een nieuwe databaseversie met een migratiestap in `onupgradeneeded`. [Serviceworker-levenscyclus](https://web.dev/articles/service-worker-lifecycle)

## Architectuur en opslag

| Onderdeel | Verantwoordelijkheid |
| --- | --- |
| `js/core/config.js`, `questions.js` | Configuratie, unieke sleutels, bereikcontrole, willekeurige sommen en trainingsrondes |
| `js/core/game.js`, `statistics.js` | Sessiestoestand, invoer, tijdmeting, samenvattingen en rangschikking |
| `js/storage/database.js` | Versiebeheer, transacties, geïndexeerde historie en gevalideerde reservekopieën |
| `js/app.js`, `js/ui.js`, `js/views/` | Navigatie, bediening, Nederlandstalige schermen en lokale grafieken |
| `css/`, `assets/icons/` | Responsieve vormgeving, thema's en lokale PNG-iconen |
| `service-worker.js`, `manifest.webmanifest` | Atomaire installatie van de offlinebestanden, werkbereik en installatiegegevens |

IndexedDB-schema 1 heeft vier stores: `sessions`, `attempts`, `questions` en `settings`. Sessie, pogingen en samenvattingen worden samen vastgelegd. Een unieke sessiesleutel voorkomt dubbel tellen bij gelijktijdige of herhaalde opslag. Pogingen hebben indexen op som en sessie. De overzichtsschermen gebruiken samenvattingen. Het openen van een som of resultaat haalt alleen de bijbehorende pogingen op.

De vraagstatistiek bewaart de laatste honderd juiste tijden voor een instelbare venstergrootte van 1–100. De volledige geschiedenis blijft beschikbaar in `attempts`. Tijdens het spelen bewaart het tabblad een tijdelijk herstelpunt in `sessionStorage`. [IndexedDB-transacties en schema-upgrades](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)

## Tests uitvoeren

Gebruik Node.js 20.12 of hoger. De tests gebruiken ingebouwde Node-modules en vereisen geen pakketinstallatie.

```sh
npm test
npm run test:browser
```

De browsertest gebruikt een lokaal geïnstalleerde Chromium-browser, een tijdelijke server onder `/RekenFlow/` en een nieuw, geïsoleerd profiel. Met de omgevingsvariabele `CHROME_PATH` kun je een eigen pad naar Chrome, Edge of Chromium opgeven. Voor een uitgebreide acceptatietest met twee echte sessies van 120 seconden gebruik je in PowerShell:

```powershell
$env:REKENFLOW_FULL_RUN = '1'
npm.cmd run test:browser
```

## Uitgevoerde controles en grenzen

- De 25 kerntests dekten onder andere de vier bewerkingen, onmogelijke configuraties, de laatste vijf metingen, afronding van de globale selectie, onvoltooide sommen, invoercorrectie, sessie-einde en annulering.
- Chrome testte 375 × 667, 390 × 844, 430 × 932, 1366 × 768 en 1920 × 1080. Het spel en het cijfertoetsenbord pasten bij elk formaat binnen de schermhoogte. Overzicht, instellingen en warmtekaart hadden geen horizontale pagina-overloop.
- De browsertest controleerde met echte IndexedDB-transacties dubbele opslag, gewijzigde instellingen, herstel van een export, behoud van gegevens bij een ongeldige import en rollback bij een opslagfout.
- Het doorlopen van beide spelmodi, correctie via het fysieke toetsenbord, herladen tijdens spelen, scoregrafieken, somdetails en het starten van een training na offline heropenen zijn uitgevoerd in Chrome.
- Ook het volledige acceptatiescenario is uitgevoerd met de standaardduur. Tijdens 120 seconden normale training werden twaalf sommen juist beantwoord. De daaropvolgende gerichte training duurde eveneens 120 seconden en doorliep de vastgezette selectie twee keer. Beide resultaten bleven opgeslagen.
- Chrome rapporteerde geen manifest- of installeerbaarheidsfouten. Bij een gesimuleerde release bleef de nieuwe worker wachten terwijl een spel invoer verwerkte. Na het sluiten van het testtabblad activeerde de nieuwe versie, verdween de vorige cache en bleven beide opgeslagen sessies toegankelijk.
- Installatie op een fysieke iPhone en uitvoering in Safari/WebKit vragen nog een apparaattest. Schermemulatie verifieert de afmetingen en bediening in Chromium.
- De gegevens zijn gebonden aan de browseropslag. Een verwijderd browserprofiel, gewiste websitegegevens of een verwijderd tijdelijk tabblad kan lokale gegevens of een lopende sessie kosten. Een JSON-reservekopie bewaart voltooide sessies buiten de browser.
