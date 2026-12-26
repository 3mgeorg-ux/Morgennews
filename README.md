# Morgenblick – Deine Tageszeitung

Schlanke, installationsfreie Nachrichten-Webseite für GitHub Pages. Die Nachrichten werden zentral in `news.json` gesammelt; Browser laden nur diese Ausgabe. Keine Benutzerkonten, keine zusätzlichen Dienste und keine Laufzeit-Abhängigkeiten.

## Entwicklungsstand vom 26.12.2026

Ausgangscommit: `de97c4d8e3d60e866134ab9f26cc26273294f87c`. Das ist der geprüfte GitHub-Pages-Ausgangsstand, nicht die frühere Cloudflare-Version.

- Gestaltung bleibt erhalten. Start auf einer Rubrik, Rubrikauswahl bleibt beim nächsten Öffnen erhalten.
- Merkliste und Lesestatus bleiben im jeweiligen Browser gespeichert. Merkliste enthält die vollständigen Artikeldaten, sodass Einträge auch nach Ablauf der Nachricht erhalten bleiben.
- Im geöffneten Tab wird die zentrale Ausgabe alle fünf Minuten auf Änderungen geprüft; der Knopf lädt dieselbe Datei sofort. Das löst **keinen** neuen Serverabruf aus.
- Die vorhandene GitHub Action bleibt auf zwei Stunden eingestellt. Der genaue Ausführungszeitpunkt hängt von GitHub ab.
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
