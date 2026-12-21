# Leselicht

**Der Teleprompter für den Rechner, der schon aufnimmt.** Öffne die HTML-Datei im Browser, stell den Text unter die Kamera und starte deine gewohnte Aufnahmesoftware. Leselicht braucht weder ein Videosignal noch ein Konto. Das Mikrofon bleibt beim normalen Lesen und bei der Tempomessung frei.

[HTML-Datei und Anleitung herunterladen](https://github.com/GodModeAI2025/leselicht/releases/latest) · [Anleitung](docs/ANLEITUNG.md) · [Prüfbericht](docs/PRUEFUNG.md) · [Quellen und Lizenzen](THIRD_PARTY_NOTICES.md)

![Leselicht mit Skriptbibliothek, Leselinie und Steuerung](docs/Leselicht.png)

## In einer Minute zum ersten Take

1. **Leselicht.html** herunterladen, an einen festen Ort legen und per Doppelklick öffnen. Im Quellordner ist **index.html** dieselbe Anwendung.
2. **Neues Skript** wählen, Text einfügen und zu **Lesen** wechseln. Mit dem Beispiel **Sprechprobe** lässt sich sofort ausprobieren, wie die Pausen wirken.
3. Über die Tempoanzeige **Tempo messen** wählen. Lies den kurzen Ausschnitt in deinem Rhythmus und übernimm das gemessene Tempo. Wenn der Beitrag eine feste Länge haben soll, kannst du stattdessen die Sendezeit vorgeben.
4. Über **Lesefenster** das **Schwebende Fenster** dicht unter die Kamera verschieben. Wähle bei Bedarf **Zweites Fenster** oder **Nur Text**. Die Leertaste im aktiven Lesefenster oder ein Klick in den Text startet und pausiert den Lauf.

![Kompakte Leseansicht über der Aufnahme](docs/Lesefenster.png)

Wähle bei einer Bildschirmaufnahme gezielt das aufzunehmende Fenster. Bei einer Aufnahme des ganzen Monitors kann auch der Prompter sichtbar sein. Ein kurzer Test vor dem ersten Take schützt vor Überraschungen.

## Beim Schreiben und Lesen

- TXT, Markdown und DOCX öffnen oder ins Fenster ziehen. Regiehinweise, Pausen und Sprungmarken direkt im Editor setzen.
- Zwischen Marken oder Absätzen springen, im Sprechtext suchen und eine Stelle für den nächsten Versuch merken.
- In Hauptfenster und Lesefenster dieselbe Skriptzeit mit eigenem Zeilenumbruch verwenden. Die Fenster teilen Tempo, Schrift und Position. Beim Schließen des Lesefensters pausiert die Wiedergabe.
- Zwischen 40 und 320 Wörtern pro Minute wählen, Farben und Leselinie einstellen, für Spiegelglas horizontal oder vertikal spiegeln und ohne akustisches Signal vorlaufen lassen.
- Optional auf Sprechpausen reagieren. Dafür braucht Leselicht eine ausdrückliche Aktivierung und einen Mikrofonzugriff. Es misst nur den Pegel. Musik oder Hintergrundgeräusche können den Text bewegen.
- Frühere Fassungen aufrufen, bei parallelen Bearbeitungen beide Texte erhalten und nach einem Tababbruch lokale Entwürfe prüfen.

## Wo liegen die Texte?

Die App läuft aus **einer HTML-Datei**. Sie enthält alle für den Betrieb benötigten Skripte, Symbole, Lizenztexte und Stile. Sie lädt keine Bibliotheken aus dem Netz. Nur selbst geöffnete Links verlassen die App. Auch die Sprechpausensteuerung sendet keinen Ton.

Die Bibliothek liegt im Browserprofil. Ein Export als TXT oder Markdown sichert ein Skript. Über **Sicherung** erhältst du alle aktuellen Skripte einschließlich Papierkorb, Favoriten und Leseeinstellungen als JSON. Lege vor einem Browserwechsel, einem Umzug der HTML-Datei oder dem Löschen von Websitedaten eine Kopie an. Bei eingeschränktem Speicher zeigt die App, ob Änderungen nur in diesem Tab vorliegen. Details stehen in der [Anleitung](docs/ANLEITUNG.md).

## Entwicklung

Für die Nutzung genügt die fertige Datei. Für einen Neubau werden Node.js ab 22.16 und npm benötigt.

~~~sh
npm ci --ignore-scripts
npm run build
npm test
npm run format:check
~~~

`src/model.js` bildet den Skripttext auf eine Zeitachse ab. `src/lines.js` setzt die Zeilen je Fenster, `src/transport.js` steuert Wiedergabe und optionalen Mikrofonpegel. `src/storage.js` hält Skripte und Fassungen in IndexedDB. `tools/build.mjs` integriert die erlaubten Abhängigkeiten und berechnet den Skript-Hash für die Content Security Policy. `npm test` vergleicht den ausgelieferten Stand mit den Quellen und führt die Kernprüfungen aus.

~~~sh
npx playwright install chromium webkit firefox
npm run qa
~~~

Die Browserprüfungen schreiben ihre Ergebnisse standardmäßig nach `artifacts/`. Sie verwenden getrennte Testprofile, Beispieldaten und für die Pegelprobe eine synthetische Tondatei. Die Tests für den Wiederanlauf beenden absichtlich einen isolierten Chromium-Renderer. `CHROME` kann auf die lokale Chrome-Anwendung zeigen. `ENGINES` und `CASES` begrenzen die Auswahl, `QA_INPUT` wählt eine andere HTML-Datei und `QA_OUT` den Ausgabeordner. Nach einem vollständigen Lauf erstellt `node tools/report.mjs artifacts` aus den Protokollen eine überprüfte JSON-Bilanz.

Der [Überblick von Descript](https://www.descript.com/blog/article/best-teleprompter-tools) gab Anregungen zur Platzierung, Spiegelung und Steuerung. Leselicht hat eine eigene Oberfläche und eigene Mustertexte. Die Hinweise im [Quellenverzeichnis](THIRD_PARTY_NOTICES.md) sind in der App unter **Datenschutz und Lizenzen** erreichbar.
