# Morgenblick – Deine Tageszeitung

Schlanke, installationsfreie Nachrichten-Webseite für GitHub Pages. Die Nachrichten werden zentral in `news.json` gesammelt; Browser laden nur diese Ausgabe. Keine Benutzerkonten, keine zusätzlichen Dienste und keine Laufzeit-Abhängigkeiten.

## Entwicklungsstand vom 26.12.2026

Ausgangscommit: `de97c4d8e3d60e866134ab9f26cc26273294f87c`. Das ist der geprüfte GitHub-Pages-Ausgangsstand, nicht die frühere Cloudflare-Version.

- Gestaltung bleibt erhalten. Start auf einer Rubrik, Rubrikauswahl bleibt beim nächsten Öffnen erhalten.
- Merkliste und Lesestatus bleiben im jeweiligen Browser gespeichert. Merkliste enthält die vollständigen Artikeldaten, sodass Einträge auch nach Ablauf der Nachricht erhalten bleiben.
- Im geöffneten Tab wird die zentrale Ausgabe alle fünf Minuten auf Änderungen geprüft; der Knopf lädt dieselbe Datei sofort. Das löst **keinen** neuen Serverabruf aus.
- Die GitHub Action ist auf 15 Minuten eingestellt. GitHub kann geplante Läufe verzögern oder auslassen; der Zeitplan ist keine Garantie.
- Maximal 30 Treffer je Rubrik, URL- und Titeldubletten entfernen, Datum absteigend. Bei Nachrichtenthemen gilt eine Altersgrenze, bei Ninja-Rezepten dürfen passende ältere Inhalte erscheinen. Sieben geprüfte Geräte-Ratgeber bleiben unabhängig vom Nachrichtendatum verfügbar und sind ausdrücklich als undatiert gekennzeichnet. Die Titelauswahl und Quellenfilter sind bewusst konservativ.
- Bei Teilausfall werden passende vorhandene Artikel fehlgeschlagener Quellen übernommen. Bei Totalausfall bleiben der vorherige Datenstand und Zeitstempel erhalten. Ein erster vollständiger Totalausfall ohne vorherige Datei bricht ab.
- Nach HTTP 429 werden weitere Abrufe des betroffenen Hosts bis zum nächsten Lauf pausiert, statt die Sperre zu verschärfen.
- Direkte RSS-Angebote bevorzugen, Google News als Ergänzung nutzen. Google News enthält häufig keine Artikelbilder, die Anwendung erfindet keine Ersatzbilder. Quellenfehler werden in der Anzeige benannt.
- Ninja: Combi, CREAMi ohne Deluxe, SLUSHi und Pizzaofen werden separat gesucht. Google-News-Abfragen können gedrosselt werden; keine Garantie auf Ergebnisse. Werbung und nicht passende Geräte werden möglichst ausgeschlossen.
- Smart Home nutzt heise und Golem statt des vorher fehlerhaften Feedpfads; Wiesbaden nutzt u. a. die amtlichen Pressemitteilungen, Wiesbaden aktuell, Merkurist Wiesbaden. Für Rheingau bleibt eine gezielte Suchabfrage bestehen.
- Google-News-Suchabfragen für NIUS und COMPACT sind keine bestätigten direkten RSS-Feeds dieser Anbieter.

## Bilder-Erweiterung (Teststand 26.12.2026)

- Zusätzliche direkt geprüfte RSS-Quellen: Rentenbescheid24, Gegen Hartz, E-Bike News, Pedelec & Elektro-Fahrrad, Gaumenfreundin, Einfach Malene, Emmi kocht einfach und mobiFlip (Smart Home/ChatGPT). Suchabfragen bleiben als ergänzende Quellen bestehen.
- Bei fehlenden Artikelbildern werden bereits bekannte Bilder aus der letzten Ausgabe wiederverwendet. Danach werden nur Original-Artikel bekannter Direktquellen auf ausdrücklich veröffentlichte Vorschaubilder (Open Graph/Twitter) geprüft. Keine Google-News-Weiterleitungen, keine Bildersuche nach bloßen Schlagwörtern und keine Bildkopien auf GitHub.
- Maximal 42 zusätzliche Seitenabrufe pro Lauf und maximal sechs pro Host, mit Zeitlimit; nach 429/503 wird der Host für die Bildsuche pausiert. Das reguläre Nachrichtenlimit bleibt unverändert. Generische Seitenbilder, Logos, Werbebanner und Trackingbilder werden möglichst ausgesondert. Bestehende echte redaktionelle Bilder bleiben erhalten. URLs sind keine Garantie für abrufbare Bilder oder die sachliche Bildzuordnung durch den Herausgeber.
- Die Oberfläche, die Merkliste und der automatische Abrufzeitplan bleiben unangetastet.

## Wartung

Die HTML-Oberfläche steht in `index.html`. Quellen, Filter und Ausfallsicherung stehen in `scripts/build-news.mjs`.

```sh
node --test tests/build-news.test.mjs
node scripts/build-news.mjs
```

Der zweite Befehl ruft echte Quellen ab und aktualisiert die Datei im aktuellen Ordner. Ein separater Test ohne Änderung der produktiven Datei:

```sh
cp news.json /tmp/morgenblick-test.json
MORGENBLICK_OUTPUT=/tmp/morgenblick-test.json node scripts/build-news.mjs
```

Optionaler DOM-Funktionstest (nur für Entwicklung, keine Laufzeit-Abhängigkeit):

```sh
npm install --prefix /tmp/morgenblick-dom --no-audit --no-fund jsdom
NODE_PATH=/tmp/morgenblick-dom/node_modules node --test tests/ui.test.cjs
```

**Noch ausstehend:** Prüfung mit einem echten Browser auf den Zielgeräten, wiederholte erfolgreiche Abrufe auf GitHub Actions sowie Freigabe der Entwicklungsfassung. Die bestehende Live-Version bleibt bis zur gezielten Übernahme unverändert.

## Lokaler Entwicklungsstand 27.12.2026

- Eine zentrale Ausgabe, deren letzter erfolgreicher Stand mehr als 35 Minuten zurückliegt, wird ausdrücklich als verspätet gekennzeichnet. Ein neuer Abrufversuch wird vom letzten erfolgreichen Stand unterschieden. Alte Antworten überschreiben keine bereits angezeigte neuere Ausgabe. Der manuelle Knopf lädt weiterhin nur die bereitgestellte Ausgabe; ein echter Serverabruf ist separat zu lösen.

## Separater Abrufdienst – Entwicklungsstand 27.12.2026 (nicht veröffentlicht)

Die statische GitHub-Pages-Webseite kann keine GitHub-Action mit Schreibrecht ohne authentifizierten Server starten. Der vorhandene GitHub-Zeitplan läuft nachweislich nicht regelmäßig. In dieser Arbeitskopie liegt deshalb ein **separater, optionaler** Abrufdienst unter `refresh-service/`. Der alte Cloudflare-Stand bleibt unangetastet.

- Der Dienst akzeptiert ausschließlich den fest konfigurierten Morgennews-Zweig und nur authentifizierte manuelle Anfragen von der Morgennews-Web-Origin. Ein zufälliger persönlicher Abrufschlüssel (mindestens 32 Zeichen) wird nur im Speicher des geöffneten Tabs gehalten; ein GitHub-Token liegt ausschließlich als Worker-Secret vor. Keine Schlüssel in HTML, GitHub-Dateien, URLs oder Chat.
- Ein angeforderter oder laufender GitHub-Auftrag zählt **nicht** als neue Ausgabe. Der Browser wartet auf einen neueren Zeitstempel im zentralen Nachrichtenbestand; bei Fehler oder Zeitüberschreitung bleiben die bisherigen Artikel sichtbar.
- Die getrennte Testkonfiguration hat **keinen Cron** und kann nur einen Entwicklungszweig auslösen. Vor einem realen Test müssen dessen Existenz, die Pages-Quelle und das fehlende Produktions-Deployment bei einem Entwicklungs-Push geprüft werden. Der Endpunkt im HTML bleibt absichtlich leer, bis ein verifizierter Dienst bereitsteht.
- Nach Freigabe wäre als Produktionskonfiguration ein eigenständiger Worker mit `TARGET_REF = "main"` und `crons = ["10,25,40,55 * * * *"]` möglich. Dieser prüft den letzten tatsächlichen Abrufversuch und startet nur bei mehr als 20 Minuten Alter / nicht erreichbarer Ausgabe. GitHub-Workflow-Laufstatus und zwei Minuten Schonfrist vermeiden unnötige Aufträge; die vorhandene GitHub-Concurrency serialisiert parallele Starts. Das ist eine zusätzliche Ausfallsicherung, keine garantierte 15-Minuten-Zustellung.
- Voraussetzung: Kostenfreiheit im tatsächlichen Cloudflare-Konto prüfen, keine Umstellung auf einen kostenpflichtigen Tarif. Ein auf ausschließlich Morgennews beschränktes Fine-grained GitHub-Token mit Actions: Write wird im getrennten Dienst als Secret `GITHUB_ACTIONS_TOKEN` hinterlegt, der persönliche Schlüssel als `REFRESH_KEY`. Keine echten Zugangsdaten für lokale Tests.
- Abnahme: separater Testzweig, authentifizierter Testabruf, GitHub-Auftrag und neue **Testdatei** tatsächlich nachweisen, fehlgeschlagenen Abruf simulieren. Erst anschließend Produktionsfreigabe einholen; alte Version, Merkliste und Nutzereinstellungen unverändert lassen.

Testbefehl (lokale GitHub-/Browserantworten simuliert):
```sh
NODE_PATH=/tmp/morgenblick-dom/node_modules node --test tests/*.test.*
```

## Ninja-Prüfung 27.12.2026 (Entwicklung)

Vier echte Suchfeed-Abrufe lieferten HTTP 200: 10/32/20/6 Rohmeldungen für Combi/CREAMi/SLUSHi/Pizzaofen. Nur zwei SLUSHi-Beiträge waren sachlich geeignet, aber älter als 30 Tage. Der lokale Auswahltest ergibt 17 Einträge: 15 dauerhafte Gerätehinweise (davon vier Video-Links) und zwei ausdrücklich ältere Fachbeiträge; Combi 4, CREAMi 4, SLUSHi 6, Pizzaofen 3. Keine tagesaktuellen Meldungen vorgetäuscht. Acht neue Links wurden per Artikelabruf bzw. YouTube-oEmbed geprüft. Video-Metadaten erfolgreich, Wiedergabe nicht getestet; keine Player/Autoplay. Der direkte Pizza-Rezeptlink nennt keine Modellnummer, beschreibt aber den Drehknopf-Ofen. Ein anderes Rezept bezog sich auf den Ninja Artisan und wurde ebenso wie ein CREAMi-Deluxe-Rezept ausgeschlossen. Der Live-Datenstand bleibt unverändert.
