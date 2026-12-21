import { str, ic, logo, button, b, github, toggle, range, option, link } from './ui.js'
import { supportsFloat } from './companion.js'
import { supportsVoice } from './transport.js'
export function shell() {
  return `<main class="workspace" data-view="read" data-screen="read"><h1 id="area-title" class="sr" hidden></h1>
  <section class="library" aria-label="Skriptbibliothek">
    <div class="brand"><img src="${logo}" alt="" width="34" height="34"><span>Leselicht</span>${b('shelf', 'Seitenleiste ausblenden', 'panel-left', { kind: 'hide-small' })}</div>
    <div class="library-top">
      ${button('create', 'Neues Skript', 'plus', { kind: 'new', hint: 'Neues Skript (⌘/Strg + Umschalt + L)' })}
      <label class="find">${ic('search', 17)}<input type="search" id="find" aria-label="Skripte suchen" placeholder="Skripte suchen" autocomplete="off" spellcheck="false"></label>
    </div>
    <div class="collection"><h2 id="collection">Skripte</h2>${b('favourites', 'Nur Favoriten anzeigen', 'star', { extra: 'aria-pressed="false"' })}</div>
    <div class="documents" role="list" aria-labelledby="collection" tabindex="0"></div>
    <div class="library-foot">
      <div class="small-status" id="saved" role="status" aria-atomic="true"></div>
      ${button('import', 'Datei öffnen', 'folder-open') + button('backup', 'Sicherung', 'hard-drive') + button('trash', 'Papierkorb', 'trash-2')}
      <div class="about-tools">${button('check', 'Browser prüfen', 'monitor-check') + b('help', 'Hilfe und Tastenkürzel', 'circle-help') + github()}</div>
    </div>
  </section>
  <div id="main">
    <header class="toolbar">
      <div class="heading">${b('shelf', 'Seitenleiste einblenden', 'panel-left-open', { kind: 'restore-shelf' })}
       <div class="headline"><h1 id="current-title"></h1><div id="subtitle"></div></div></div>
      <nav class="chooser" aria-label="Arbeitsbereich">
        ${button('edit', 'Schreiben', 'pen-line', { size: 16 }) + button('read', 'Lesen', 'monitor-play', { size: 17 })}
      </nav>
      <div class="toolbar-actions">
        ${button('window', 'Lesefenster', 'picture-in-picture-2', { kind: 'lift', caption: 'Lesefenster', extra: 'aria-haspopup="dialog"' })}
        ${b('full', 'Vollbild', 'maximize', { kind: 'full-btn', hint: 'Vollbild (V)' }) + b('script', 'Skriptaktionen', 'ellipsis', { extra: 'aria-haspopup="dialog"' })}
      </div>
    </header>
    <div id="alert" hidden role="status"></div>
    <div class="body">
     <div id="production">
      <div id="stage"></div>
      <section id="editor" aria-label="Skript bearbeiten">
       <div class="edit-sheet">
        <label class="sr" for="title">Skripttitel</label>
        <input id="title" type="text" maxlength="120" spellcheck="false" placeholder="Titel eingeben" autocomplete="off">
        <div class="edit-tools" role="group" aria-label="Regieanweisungen einfügen">
         ${button('mark', 'Marke einfügen', 'flag', { caption: 'Marke', size: 16 })}
         ${button('break', 'Pause einfügen', 'timer', { caption: 'Pause', size: 17 })}
         ${button('stop', 'Stopp einfügen', 'circle-pause', { caption: 'Stopp', size: 16 })}
         ${button('note', 'Regie · Hinweis einfügen', 'message-square-text', { caption: 'Regie', size: 16 })}
         ${b('bold', 'Betonung umschalten', 'bold', { hint: 'Betonung (⌘/Strg + B)' })}
         ${b('undo', 'Textänderung rückgängig', 'undo-2', { hint: 'Rückgängig (⌘/Strg + Z)' }) + b('redo', 'Textänderung wiederholen', 'redo-2', { hint: 'Wiederholen (⌘/Strg + Umschalt + Z)' })}
         ${b('history', 'Fassungen öffnen', 'history') + b('syntax', 'Schreibweisen erklären', 'circle-help')}
        </div>
        <label class="sr" for="body">Sprechtext</label>
        <textarea id="body" aria-describedby="word-stats" placeholder="Schreib deinen Text oder füge ihn hier ein …" autocomplete="off" autocapitalize="sentences" spellcheck="false"></textarea>
        <div class="edit-end">
         <div><p id="word-stats"></p><span id="save-hint" class="note"></span></div>
         ${button('here', 'Ab hier lesen', 'play', { kind: 'primary', size: 17, hint: 'Ab der Schreibmarke lesen (⌘/Strg + Enter)' })}
        </div>
       </div>
      </section>
      <section id="vacant" class="blank" hidden>
       ${ic('book-open', 42)}<h2>Dein nächstes Skript</h2>
       <p>Schreibe direkt hier oder öffne eine Datei von deinem Gerät.</p>
       ${button('create', 'Neues Skript', 'plus', { kind: 'primary' }) + button('import', 'Datei öffnen', 'folder-open')}
      </section>
     </div>
     <section id="options" aria-labelledby="option-title"></section>
    </div>
  </div>
  <nav class="mobile" aria-label="Bereiche">
    ${button('library', 'Skripte', 'files') + button('edit', 'Schreiben', 'pen-line') + button('read', 'Lesen', 'monitor-play') + button('options', 'Optionen', 'sliders-horizontal')}
  </nav>
 </main>`
}
function picker(label, key, v, list) {
  return `<div class="row-control"><label for="setting-${key}">${str(label)}</label><select data-setting="${key}" id="setting-${key}">${list.map(([val, n]) => option(val, n, v === val)).join('')}</select></div>`
}
export function settingsPane(s) {
  return `<div class="option-title"><h2 id="option-title">Optionen</h2>${b('close-options', 'Optionen schließen', 'x')}</div>
  <div class="option-body" tabindex="0" role="region" aria-label="Leseeinstellungen">
   <fieldset><legend>Lesetempo</legend>
     ${range('Wörter pro Minute', 'wpm', s.wpm, 40, 320, 1, '')}
     <div class="presets tempo">${[100, 130, 160, 190].map((v) => button('preset', v + ' Wörter pro Minute', '', { caption: String(v), key: v })).join('')}</div>
     ${picker('Vorlauf', 'countdown', s.countdown, [
       [0, 'Aus'],
       [3, '3 Sekunden'],
       [5, '5 Sekunden'],
       [10, '10 Sekunden']
     ])}
     ${toggle('Wiederholen', 'repeat', s.repeat)}
     ${button('measure', 'Tempo messen', 'timer', { kind: 'row-pick' })}
     ${button('voice', 'Sprechpausen', 'mic', { kind: 'row-pick' })}
   </fieldset>
   <fieldset><legend>Schrift und Zeilen</legend>
     ${picker('Schrift', 'family', s.family, [
       ['system', 'System'],
       ['serif', 'Serife'],
       ['mono', 'Monospace']
     ])}
     ${range('Schriftgröße', 'size', s.size, 16, 112, 1, ' px')}
     <small id="effective"></small>
     ${range('Textbreite', 'width', s.width, 40, 100, 1, ' %')}
     ${range('Zeilenhöhe', 'leading', s.leading, 108, 200, 2, ' %')}
     ${picker('Ausrichtung', 'align', s.align, [
       ['left', 'Links'],
       ['center', 'Mittig'],
       ['right', 'Rechts']
     ])}
     ${toggle('Fettschrift', 'bold', s.bold)}
   </fieldset>
   <fieldset><legend>Lesefläche</legend>
     <div class="swatches" role="group" aria-label="Lesefarben">${[
       ['night', 'Nacht'],
       ['paper', 'Weiß'],
       ['cream', 'Papier'],
       ['green', 'Grün']
     ]
       .map(
         ([key, title]) =>
           `<button type="button" class="swatch" aria-label="${title}" data-palette="${key}" data-action="palette" data-key="${key}"><span>Aa</span>${title}</button>`
       )
       .join('')}</div>
     ${range('Leselinie von oben', 'cue', s.cue, 12, 80, 1, ' %')}
     ${toggle('Leselinie zeigen', 'guide', s.guide)}
     ${toggle('Gelesenes abdunkeln', 'dim', s.dim)}
     ${toggle('Regiehinweise zeigen', 'showNotes', s.showNotes)}
   </fieldset>
   <fieldset><legend>Prompterglas</legend>
     ${toggle('Horizontal spiegeln', 'mirrorX', s.mirrorX) + toggle('Vertikal spiegeln', 'mirrorY', s.mirrorY)}
   </fieldset>
   <fieldset><legend>Beim Vorlesen</legend>
     ${navigator.wakeLock?.request ? toggle('Bildschirm wach halten', 'keep', s.keep, 'Nur während des Leselaufs.') : '<p class="note">Dein Browser kann den Bildschirm nicht wach halten.</p>'}
     ${button('help', 'Hilfe und Tastenkürzel', 'keyboard', { kind: 'row-pick' }) + button('check', 'Browser prüfen', 'monitor-check', { kind: 'row-pick' })}
   </fieldset>
   ${button('reset-settings', 'Optionen zurücksetzen', 'rotate-ccw', { kind: 'wide' })}
  </div>`
}
export function item(action, title, sub, icon, key = '', danger = false) {
  return `<button class="item${danger ? ' danger' : ''}" type="button" data-action="${action}" data-key="${str(key)}">${ic(icon, 20)}<span><strong>${str(title)}</strong>${sub ? '<small>' + str(sub) + '</small>' : ''}</span>${ic('chevron-right', 16)}</button>`
}
export function aboutReader() {
  return `<div class="rows">${supportsFloat() ? item('float', 'Schwebendes Fenster', 'Bleibt im Vordergrund. Ziehe es unter die Kamera.', 'picture-in-picture-2') : '<p class="inline-notice">' + ic('info') + '<span>Das schwebende Fenster ist hier nicht verfügbar. Verwende ein eigenes Fenster oder einen aktuellen Chrome-Browser auf dem Rechner.</span></p>'}
 ${
   item(
     'open-window',
     'Zweites Fenster',
     'Zum Verschieben oder für einen zweiten Bildschirm.',
     'app-window'
   ) + item('focus', 'Nur Text', 'Blendet die Bedienung aus. F oder Esc bringt sie zurück.', 'focus')
 }
 </div><p class="note">Beide Fenster lesen dieselbe Stelle. Lass das Hauptfenster geöffnet. Wenn du den ganzen Bildschirm aufzeichnest, kann der Text in der Aufnahme erscheinen. Wähle in deiner Aufnahmesoftware nur das gewünschte Fenster.</p>
 <p class="note">Leselicht braucht kein Kamerabild. Das Mikrofon bleibt aus, bis du die Sprechpausen aktivierst und einen Leselauf startest.</p>`
}
export function instructions() {
  return `<p>Füge die Anweisungen in <b>eigene Zeilen</b> ein. Du kannst dafür die Tasten über dem Text verwenden. Leselicht zeigt sie getrennt vom Sprechtext.</p>
 <dl class="guide">
 <dt># Einleitung</dt><dd>Setzt eine benannte Sprungmarke. Öffne in der Leseansicht oben links die Abschnitte.</dd>
 <dt>[Pause 2s]</dt><dd>Hält den Text für zwei Sekunden an. Der Timer zählt weiter. Auch 1,5 Sekunden sind möglich.</dd>
 <dt>[Stopp]</dt><dd>Hält vor dem nächsten Abschnitt an, bis du mit der Leertaste fortsetzt.</dd>
 <dt>[Regie: Blick heben]</dt><dd>Zeigt den Hinweis für vier Sekunden eingeblendeter Skriptzeit. Die Regie kannst du in den Optionen ausblenden.</dd>
 <dt>Eine **wichtige** Frage</dt><dd>Betont einzelne Wörter innerhalb einer Zeile.</dd>
 </dl><p class="note">Die Gesamtdauer ist ein Richtwert für das gewählte Lesetempo. Sie enthält die festen Pausen. Vorlauf, Wartezeiten und manuelle Stopps kommen hinzu.</p>`
}
export function help() {
  return `<p>Öffne dein Skript oder probiere die Sprechprobe aus. Richte das Lesefenster dicht unter der Kamera aus. Starte die Aufnahme in deiner gewohnten Software.</p>
 <div class="rows">${item('window', 'Lesefenster einrichten', 'Über einer anderen App oder auf einem zweiten Bildschirm.', 'picture-in-picture-2') + item('syntax', 'Mit Regiezeichen schreiben', 'Marken, Pausen, Stopps und Betonung.', 'flag') + item('voice', 'Sprechpausen erkennen', 'Optionaler Mikrofonpegel für den Leselauf.', 'mic')}</div>
 <h3>Steuern</h3><p>Tippe auf die Lesefläche, um zu starten oder anzuhalten. Ziehe den Text mit der Maus oder dem Finger zur richtigen Zeile. Auch das Mausrad funktioniert.</p>
 <dl class="shortcuts">${[
   ['Leertaste', 'Starten oder pausieren'],
   ['↑ / ↓', 'Eine Zeile zurück oder vor'],
   ['← / →', 'Fünf Sekunden zurück oder vor'],
   ['Bild ↑ / ↓', 'Vorige oder nächste Marke, sonst Absatz'],
   ['Pos1 / Ende', 'Anfang oder Ende'],
   ['− / +', 'Tempo um 5 Wörter ändern'],
   ['M', 'Horizontal spiegeln'],
   ['F', 'Nur Text ein- oder ausblenden'],
   ['V', 'Vollbild, wenn verfügbar'],
   ['Esc', 'Schließen, zurück oder pausieren'],
   ['⌘ / Strg + Z', 'Textänderung rückgängig machen'],
   ['⌘ / Strg + ⇧ + Z', 'Textänderung wiederholen'],
   ['⌘ / Strg + B', 'Auswahl im Editor betonen'],
   ['⌘ / Strg + Enter', 'Ab Schreibmarke lesen'],
   ['⌘ / Strg + S', 'Fassung sichern']
 ]
   .map(([k, v]) => '<dt><kbd>' + str(k) + '</kbd></dt><dd>' + str(v) + '</dd>')
   .join('')}</dl>
 <p class="note">Tasten wirken im aktiven Leselicht-Fenster. Auf Schaltflächen löst die Leertaste die gewählte Aktion aus. Ein Presenter kann die Tasten für den Seitenwechsel senden.</p>
 <div class="rows">${item('check', 'Browser prüfen', '', 'monitor-check') + item('privacy', 'Datenschutz und Lizenzen', '', 'shield-check')}</div>`
}
export function voicePane(p) {
  const on = p.arm
  return `<p>Mit dieser Option wartet Leselicht auf ein hörbares Signal. Wird es ruhig, bleibt der Text nach einer kurzen Nachlaufzeit stehen. Mit dem nächsten Signal läuft er im eingestellten Tempo weiter.</p>
 <p>Leselicht misst die Lautstärke lokal. Es erkennt keine Wörter und zeichnet keinen Ton auf. Auch Musik oder Geräusche können den Text bewegen.</p>
 <p class="inline-notice">${ic('info')}<span>Auf dem Aufnahmerechner kann ein zweiter Zugriff aufs Mikrofon die Aufnahme stören. Probiere das vor dem ersten Take aus. Der normale Leselauf braucht kein Mikrofon.</span></p>
 ${
   supportsVoice()
     ? `<fieldset>
 ${range('Empfindlichkeit', 'sensitivity', p.prefs.sensitivity, 20, 75, 1, '')}
 <small>Weiter rechts reagiert der Text auch auf leisere Töne.</small>
 ${range('Nachlauf', 'hold', p.prefs.hold, 150, 2000, 50, ' ms')}
 </fieldset>
 <p class="note">Das Mikrofon wird beim Start angefragt und beim Pausieren freigegeben. Die Option gilt nur für das aktuelle Skript in diesem Fenster.</p>
 ${button('toggle-mic', on ? 'Sprechpausen ausschalten' : 'Für den nächsten Leselauf aktivieren', on ? 'mic-off' : 'mic', { kind: 'primary wide' })}`
     : '<p>Die Mikrofonfunktion ist in dieser Umgebung nicht verfügbar. Verwende die normale Wiedergabe.</p>'
 }`
}
export function privatePane() {
  return `<p>Leselicht arbeitet in deinem Browser. Das Skript wird lokal gespeichert. Beim Löschen der Websitedaten, im privaten Modus oder beim Umzug in ein anderes Profil können Texte verloren gehen. Eine heruntergeladene Sicherung schützt dich davor.</p>
 <p>Die Seite fragt nie nach der Kamera. Die optionale Sprechpausenerkennung wertet den Mikrofonpegel in diesem Fenster aus. Leselicht überträgt weder Text noch Audio und bindet keine externen Schriftarten, Analysedienste oder KI-Werkzeuge ein.</p>
 <p>Auf einem gemeinsam genutzten Gerät können andere Personen im selben Browserprofil deine Texte sehen. Schließe auch das Lesefenster, wenn du fertig bist.</p>
 <h3>Quellen und Lizenzen</h3><p>Leselicht 1.0.0 · Eigene Beispieltexte, eigenes Zeichen. Externe Links öffnen sich erst nach deinem Klick.</p>
 ${link('https://www.descript.com/blog/article/best-teleprompter-tools', 'Artikel über Teleprompter')}
 ${document.getElementById('licences').innerHTML}
 <p>${github()} Projekt auf GitHub</p>`
}
