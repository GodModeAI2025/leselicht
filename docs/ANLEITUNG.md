# Mit Leselicht aufnehmen

## Der erste Take

1. **Leselicht.html** per Doppelklick öffnen. Falls du direkt aus dem Quellordner arbeitest, heißt dieselbe Datei **index.html**. Lass das Fenster während der Aufnahme geöffnet.
2. Unter **Neues Skript** deinen Text einfügen oder **Datei öffnen** wählen. Für einen ersten Versuch reicht die mitgelieferte **Sprechprobe**.
3. **Lesen** wählen. Unten links beim Tempo öffnet sich die Einstellung in Wörtern pro Minute. Wähle **Tempo messen**, lies den kurzen Absatz und stoppe die Uhr beim letzten Wort. Übernimm den Vorschlag oder gib eine Sendezeit wie `2:30` ein und wähle **Tempo berechnen**.
4. Über **Lesefenster** das **Schwebende Fenster** öffnen. Schiebe es möglichst dicht unter die Kamera und ziehe es so schmal, dass dein Blick wenig wandern muss. Wenn dein Browser diese Funktion nicht anbietet, wähle **Zweites Fenster** oder **Nur Text**.
5. Die Aufnahme in deiner gewohnten Software starten. Ein Klick in die Lesefläche startet den stillen Vorlauf. Die Leertaste im aktiven Lesefenster hält an und setzt fort.

**Bei Bildschirmaufnahmen** in der Aufnahmesoftware gezielt das gewünschte Anwendungsfenster als Quelle wählen. Wer den ganzen Monitor aufzeichnet, kann das darüberliegende Skript mit aufnehmen. Eine kurze Probe mit anschließender Wiedergabe zeigt, was tatsächlich im Bild landet.

## Ruhig lesen

Die gelbe Markierung zeigt die Lesestelle. Mit den Reglern unter **Optionen** stellst du Schrift, Zeilenhöhe, Textbreite, Ausrichtung, Farbe und die Höhe der Leselinie ein. Die tatsächliche Schriftgröße passt sich an kleine Fenster an. Für Spiegelglas lässt sich der Text horizontal und vertikal spiegeln. Die Tasten bleiben lesbar.

Das Hauptfenster und sein Lesefenster verwenden dieselbe Skriptzeit. Ein schmaleres Fenster bricht die Wörter anders um. Du kannst im Lesefenster das Tempo verändern, die Schrift anpassen und die Wiedergabe bedienen. Beim Schließen pausiert der Leselauf. Für einen weiteren Bildschirm eignet sich das separate Fenster. Ein normales Browserfenster kann hinter anderen Anwendungen liegen.

Bewege im Fokusmodus die Maus oder nutze die Tastatur, um die Steuerung wieder einzublenden. Ein Klick auf die Zeit rechts unten wechselt zwischen Gesamtdauer und Restzeit. Der Vorlauf lässt sich ausschalten oder auf drei, fünf oder zehn Sekunden stellen. Er gilt für den Start am Anfang. Mit **Wiederholen** beginnt der Text nach dem Ende von vorn.

## Das Manuskript vorbereiten

Die Regietasten im Editor setzen die Zeichen für dich. Jede Anweisung steht in einer eigenen Zeile. Hervorhebungen können mitten im Text stehen.

~~~text
# Ankunft
Heute sprechen wir über einen ganz **besonderen** Ort.
[Pause 1,5s]
[Regie: Blick heben]
Bist du bereit?
[Stopp]
# Der erste Schritt
Dann gehen wir los.
~~~

| Zeichen | Wirkung |
| --- | --- |
| `# Ankunft` | Setzt eine benannte Sprungmarke. |
| `[Pause 1,5s]` | Hält die Zeilen für die angegebene Zeit an. Die Pause zählt zur Skriptdauer. |
| `[Stopp]` | Wartet zwischen zwei Passagen auf dein Zeichen zum Weiterlaufen. |
| `[Regie: Blick heben]` | Blendet einen kurzen Hinweis für vier Sekunden Skriptzeit ein. Halte den Hinweis kurz, besonders im kleinen Fenster. |
| `**besonders**` | Hebt den Text farblich hervor. |

Die Zeitangabe ist eine Schätzung. Vorlauf, manuelle Stopps und Zeiten, in denen Leselicht auf ein Signal wartet, kommen hinzu. Die Stoppuhr ermittelt dein Tempo aus Wortzahl und verstrichener Zeit. Sie braucht kein Mikrofon.

**Noch einmal ab dem letzten Satz** geht über die Schreibmarke im Editor und **Ab hier lesen**. Für eine Wiederholung öffne in der Leseansicht links oben die Abschnitte. Mit **Stelle merken** kannst du dir zusätzlich eine Stelle pro Skript merken und zurückspringen. Die Liste zeigt Marken, bei Texten ohne Marken die einzelnen Absätze. Das Suchfeld durchsucht beides. Die Eingabetaste springt zum ersten Treffer. Bei langen Listen blätterst du mit den Pfeilen durch jeweils 25 Einträge.

## Steuern

Die Kürzel gelten im aktiven Leselicht-Fenster. Im Editor, in Eingabefeldern und auf fokussierten Schaltflächen hat die jeweilige Bedienung Vorrang. Ein Presenter, der die Tasten für den Seitenwechsel sendet, kann zwischen Abschnitten springen.

| Taste | Funktion |
| --- | --- |
| Leertaste oder Klick in den Text | Start und Pause |
| ↑ und ↓ | Zurück oder vor um eine Zeile |
| ← und → | Zurück oder vor um fünf Sekunden |
| Bild ↑ und Bild ↓ | Zur vorherigen oder nächsten Marke, sonst zum Absatz |
| Pos1 und Ende | Anfang und Ende |
| + und − | Fünf Wörter pro Minute schneller oder langsamer |
| M | Horizontal spiegeln |
| F und V | Im Hauptfenster „Nur Text“ oder Vollbild wählen |
| Esc | Dialog schließen, Fokusansicht verlassen oder pausieren. Im Lesefenster erst den Temporegler, dann das Fenster schließen. |
| ⌘ bzw. Strg mit Eingabetaste | Ab der Schreibmarke lesen |
| ⌘ bzw. Strg mit B | Auswahl im Editor betonen |
| ⌘ bzw. Strg mit Z | Änderung am Skripttext rückgängig machen. Mit Umschalttaste die Änderung wiederholen. |
| ⌘ bzw. Strg mit S | Eine Fassung sichern |

Du kannst den Text auch mit dem Mausrad oder durch Ziehen mit Maus oder Finger verschieben. Beim Verschieben pausiert er. Falls deine Aufnahmesoftware die Tastatur im Vordergrund hat, klicke direkt in das Lesefenster. Die App richtet keine globalen Tastenkürzel ein.

## Dateien und Entwürfe

- **Öffnen** unterstützt UTF-8-Text, Markdown, DOCX und Leselicht-Sicherungen. Du kannst Dateien auch ins Hauptfenster ziehen. DOCX liefert den Haupttext und erkennbare Überschriften. Bilder, Kommentare und Seitenlayout gehören nicht zum Skript. Verwende für ältere Word-Formate einen UTF-8-Export.
- **Speichern** erfolgt im Browser. Warte vor dem Schließen auf „Lokal gespeichert“. Beim erneuten Öffnen derselben Datei im selben Profil kann Leselicht die letzte Stelle der aktuellen Fassung wiederherstellen. Die Wiedergabe bleibt angehalten.
- **Skriptaktionen** unter den drei Punkten bieten TXT und Markdown zum Herunterladen, Duplizieren, Favoriten, Fassungen und den Papierkorb. Im Verlauf bleiben bis zu zwölf Stände pro Skript. Beim Wiederherstellen kannst du auch eine eigene Kopie anlegen.
- **Sicherung** lädt eine JSON-Datei mit den aktuellen Skripten, Favoriten, Papierkorb und Leseeinstellungen. Sie umfasst weder den Verlauf noch Lesestellen oder eine Mikrofonfreigabe. Beim Öffnen entstehen Kopien. Die Übernahme von Leseeinstellungen ist optional.
- **Grenzen** sind 300 Skripte einschließlich Papierkorb, 300.000 UTF-16-Codeeinheiten pro Skript, 24 MiB pro Import und 4 MiB für den entpackten Haupttext einer DOCX-Datei. Der verfügbare Browserspeicher kann kleiner sein.
- **Bei knappen Ressourcen** zeigt Leselicht „Nur in diesem Tab“ oder einen Speicherfehler. Lade dann den Text oder die Sicherung vor dem Schließen herunter. Bei zwei gleichzeitigen Änderungen am selben Skript kann eine zusätzliche „parallele Fassung“ entstehen. Vergleiche beide vor dem Aufräumen.
- **Nach einem Abbruch** werden wiedergefundene unbestätigte Entwürfe angeboten, soweit der lokale Zwischenspeicher verfügbar war. Prüfe, ob noch ein Fenster offen ist. Übernimm im Zweifel eine Kopie. Ein bestätigter aktueller Stand und ein offener Entwurf können unterschiedlich sein.

Lege die HTML-Datei vor der ersten Nutzung an ihrem dauerhaften Ort ab. Der Browser verwaltet die Texte getrennt von der Datei. Beim Verschieben der HTML-Datei, in anderen Browserprofilen und nach dem Löschen von Websitedaten kann die Bibliothek fehlen. Sichere wichtige Texte regelmäßig außerhalb des Browsers. TXT, Markdown und die JSON-Sicherung enthalten lesbaren Text.

## Mikrofon und Browser

Der normale Leselauf arbeitet offline und ohne Gerätezugriff. **Browser prüfen** zeigt die in diesem Fenster verfügbaren Funktionen. Die Kamera wird nie angefragt.

**Sprechpausen** ist eine freiwillige Zusatzfunktion. Erst nach Aktivierung und Start fragt der Browser nach dem Mikrofon. Leselicht wertet den Pegel vor Ort aus, hält bei Stille an und läuft bei einem Geräusch weiter. Es nimmt keinen Ton auf und erkennt keine Wörter. Musik und Nebengeräusche können den Text bewegen. Beim Pausieren wird das Mikrofon freigegeben. Falls die Aufnahmesoftware das Mikrofon exklusiv braucht, verwende das feste Tempo oder die Stoppuhr.

Das [schwebende Dokumentfenster](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) wird vom jeweiligen Browser bereitgestellt. Wenn es fehlt oder Fenster blockiert werden, funktioniert **Nur Text** im Hauptfenster. Der Browser kann das [Wachhalten des Bildschirms](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) ablehnen. Nach einer längeren Unterbrechung der Anzeige pausiert Leselicht, damit dir der Text nicht wegläuft.
