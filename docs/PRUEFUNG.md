# Leselicht 1.0.0 · Prüfbericht

Am 21. Dezember 2026 liefen **78 Browserprüfungen mit 1.375 bestandenen Einzelprüfungen** und 13 separate Kerntests. Alle drei Browser verwendeten dieselben 183.297 Bytes. SHA-256 der HTML-Datei

~~~text
1752ec9ebf14a2f5e6d806d5a01a4f0ff3d3d587db18fc53f9611f217134d782
~~~

Die [Prüfdaten](pruefdaten.json) nennen jeden Lauf, seine Version, die Anzahl der Prüfungen und den Hash des Detailprotokolls. Die Zählung umfasst Zustandsvergleiche, Fehlerkontrollen und Sicherheitsprüfungen. Mehrere Messwerte können in einer Prüfung zusammengefasst sein. Die Zahlen sind keine Anzahl verschiedener Funktionen.

| Browser im Test | Profile | Einzelprüfungen | Zweites Fenster | Schwebendes Dokumentfenster |
| --- | ---: | ---: | --- | --- |
| Google Chrome 159.0.8154.113 | 30 | 505 | bestanden | bestanden |
| Playwright WebKit 27.2 | 24 | 419 | bestanden | API fehlte, Alternative angezeigt |
| Playwright Firefox 162.0.1 | 24 | 451 | bestanden | bestanden |

## Aufnahme am selben Rechner

Die Datei startete in jedem Browser bei abgeschaltetem Netzwerk. Skriptlauf, Pausieren, Zeitsprünge, Textbearbeitung, echter Dateidownload und erneutes Öffnen funktionierten auch mit simuliertem Pop-up-Blocker. Es gab in den überwachten Profilen keine externen Seitenanfragen und keine Anforderung einer Videospur.

In den getrennten Fenstern haben die Tests dieselbe Zeitposition, Tempoänderungen, Größenwechsel, Pause und Schließen geprüft. Die Fenster liefen sowohl über eine lokale Datei als auch über die lokale HTTP-Testadresse. Vollbild funktionierte in allen drei Testumgebungen. Die Eigenschaften des Betriebssystems, insbesondere das Verhalten über fremden Vollbildfenstern, müssen am konkreten Aufnahmerechner geprüft werden.

Bei der Stoppuhr ermittelten die Tests aus der gemessenen Zeit und der Wortzahl den Vorschlag. Abbruch, Übernahme und Neustart wurden getrennt geprüft. Das Mikrofon blieb dabei aus. Für die zusätzliche Pegelsteuerung erhielt ausschließlich Chrome ein simuliertes Mikrofon mit einer synthetischen Testdatei aus zwei Tonabschnitten und Stille. Start, Anhalten in der Stille, Fortsetzung und Freigabe der Tonspur wurden geprüft. Die Ablehnung der Mikrofonanfrage war ein eigener Fall. Die App besitzt keine Worterkennung.

## Skripte und Wiederanlauf

- **Text und Zeit** umfassten 25.000 Wörter, einen Sprung zu Absatz 246, Regiezeichen, feste Pausen und manuelles Fortsetzen. Änderungen der Darstellung und Fenstergröße durften die Skriptzeit nicht verstellen.
- **Dateien** umfassten TXT mit Zeilenenden und UTF-8-Signatur, Markdown, ein erzeugtes DOCX mit Haupttext und Überschrift, Leselicht-JSON und ungültige Dateien. Die Prüfungen lasen die Downloads wieder ein.
- **Zwei Fenster** prüften die Übernahme in beide Richtungen mit lokaler Datei und über HTTP. Beim Lesen blieb ein geänderter Text bis zur bewussten Aktualisierung stehen. Parallele Texte lagen nach dem Neuladen und in beiden Sicherungen vor. Ein bereits geöffneter Export unterschied die angezeigte von der zwischenzeitlich gespeicherten Fassung.
- **Tababsturz** wurde in zwei frischen Chrome-Profilen erzwungen. Unmittelbar vor Abschluss der Speicherung wurde der Test-Renderer beendet. Nach Wiederöffnung waren alter bestätigter Inhalt und geretteter Entwurf als zwei getrennte Texte exportierbar. Der Schutz setzt verfügbaren lokalen Speicher voraus. Ein Stromausfall oder der Verlust des Browserprofils wurde nicht nachgestellt.
- **Speicherfehler** umfassten verweigerten Zugriff, Fehler beim ersten und späteren Schreiben sowie einen vorübergehenden Lesefehler. Die Tests verglichen die Notkopie mit dem Editor und den nach erneuter Speicherung geladenen Inhalt. Beim bewussten Verwerfen eines Entwurfs blieb die bestätigte Fassung erhalten.

## Bedienung und Gestaltung

Auf großen Flächen bleibt die Bibliothek links sichtbar, auf schmalen Flächen führt eine untere Navigation zu den vier Bereichen (`sidebars.md › Best practices`, `tab-bars.md › Best practices`, `layout.md › Adaptability`). Systemschrift, sichtbarer Tastaturfokus, große Berührungsflächen und abschaltbare Übergänge unterstützen die Bedienung (`typography.md › Using system fonts`, `accessibility.md › Mobility`, `motion.md › Best practices`). Eigene Gestaltungsentscheidungen sind der warme Lesestreifen und die dezente farbliche Betonung. Das direkte Ziehen des Textes und die Möglichkeit, den Vorlauf abzubrechen, orientieren sich an Emil Kowalskis Empfehlungen zur direkten und unterbrechbaren Bedienung. Beide Gestaltungsquellen sind mit ihrer Version im [Quellenverzeichnis](../THIRD_PARTY_NOTICES.md) hinterlegt.

| Umfang | Ergebnis |
| --- | --- |
| 357 Ansichten | Keine gemessenen Überbreiten, abgeschnittenen Knopftexte oder verdeckten Trefferzentren in den geprüften Zuständen. Enthalten sind Hell, Dunkel, Querformat und 135 % Grundschrift. |
| 90 mobile Ansichten | 1.176 gemessene aktive Bedienflächen einschließlich zugehöriger Beschriftungen erreichten mindestens 44 × 44 CSS-Pixel. |
| 84 Randproben | Die erste Zeile blieb bei oberer und unterer Leselinie, normaler sowie maximaler Schrift und Zeilenhöhe in sieben Fenstergrößen je Browser frei. |
| 456 gemessene Farbpaare | Mindestkontrast 4,54 zu 1 für die ausgewählten Texte und Hintergründe in vier Lesefarben und zwei Systemdarstellungen. |
| 22 Ansichten mit axe-core 4.14.1 | Keine gemeldete Regelverletzung. axe markierte einzelne Farbkontraste zur manuellen Prüfung. Die ergänzenden Messungen decken die ausgewählten Paare ab. |

Unter anderem korrigiert wurden eine veraltete Exportauswahl, verdeckte Zeilen bei tiefer Leselinie, kleine Trefferflächen während der Dialogöffnung und eine unzulässige Statusrolle auf der Überschrift der Abschnittssuche. Nach den Korrekturen liefen die Profile erneut.

## Grenzen und Wiederholung

Die Prüfung lief automatisiert über Playwright mit isolierten Browserprofilen. Touch, Mikrofon und Ausfälle wurden kontrolliert nachgestellt. Reale mobile Geräte, ein externer Presenter, Spiegelglas, Hardwareton, eine konkrete Aufnahmesoftware und das Verhalten von Safari auf einem physischen Gerät waren nicht Teil des Tests. Die Messungen sind keine vollständige Prüfung mit Screenreadern.

Die Befehle in der [Projektübersicht](../README.md) erzeugen neue lokale Protokolle mit `result.json` je Fall. Der Hash der HTML-Datei bleibt bei einem identischen Neubau gleich. Die einzelnen Protokolle enthalten Messzeiten und können sich von Lauf zu Lauf unterscheiden.
