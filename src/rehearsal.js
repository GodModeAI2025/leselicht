import { duration, timecode } from './model.js'
import { $, button, write, str, focus, rename } from './ui.js'

const example =
  'Wir sind vor Sonnenaufgang losgegangen. Auf dem Weg zum See hat uns der Regen überrascht. Jetzt sitzen wir im Trockenen und sehen zu, wie sich das Licht auf dem Wasser verändert.'
export function passage(source) {
  const tokens = source.words.slice(0, 34).map((t) => t.value)
  let end = -1
  // Prefer a complete sentence of a comfortable length for a short rehearsal.
  for (let i = 19; i < tokens.length; i++) {
    if (/[.!?…][»“‘"')\]]*$/u.test(tokens[i])) end = i
  }
  const words = tokens.slice(0, end + 1)
  const text = words.join(' ')
  if (end < 0 || text.length > 235) return { text: example, count: example.split(' ').length, own: false }
  return { text, count: words.length, own: true }
}
export const measuredWpm = (words, elapsed) =>
  Number.isFinite(elapsed) && elapsed > 0 ? Math.round((words * 60000) / elapsed) : 0

export class Rehearsal {
  constructor(source) {
    this.source = source
    this.sample = passage(source)
    this.rate = null
    this.start = null
  }
  panel() {
    const { text, own, count } = this.sample
    return `<p class="note">Starte die Uhr, lies laut in deinem normalen Tempo und stoppe beim letzten Wort. Dein Mikrofon bleibt aus.</p>
  <div class="trial-meta"><span>${own ? 'Dein Text' : 'Probetext'} · ${count} Wörter</span><span id="trial-time" role="timer" aria-label="Messzeit" aria-live="off">00:00,0</span></div>
  <p id="trial-text">${str(text)}</p>
  <p class="note" role="status" id="trial-result">Starte und stoppe mit der Leertaste oder per Klick.</p>
  <div class="trial-actions">${button('trial-toggle', 'Messung starten', 'timer', { kind: 'primary', extra: 'id="trial-toggle"' })}${button('trial-use', 'Tempo übernehmen', 'check', { kind: 'primary', extra: 'id="trial-use" hidden' })}</div>`
  }
  stop() {
    clearInterval(this.clock)
    this.start = null
  }
  show(elapsed) {
    const ticks = Math.floor(elapsed / 100)
    write($('trial-time'), timecode(ticks / 10) + ',' + (ticks % 10))
  }
  toggle() {
    const control = $('trial-toggle')
    const caption = (text) => {
      rename(control, text)
      write(control.querySelector('span'), text)
    }
    const help = $('trial-result')
    if (this.start === null) {
      this.rate = null
      this.start = performance.now()
      this.show(0)
      this.clock = setInterval(() => this.show(performance.now() - this.start), 100)
      control.classList.add('primary')
      $('trial-use').hidden = true
      caption('Messung stoppen')
      write(help, 'Die Uhr läuft. Drücke nach dem letzten Wort die Leertaste oder stoppe per Klick.')
      focus(control)
      return
    }
    const elapsed = performance.now() - this.start
    this.stop()
    this.show(elapsed)
    const wpm = measuredWpm(this.sample.count, elapsed)
    caption('Noch einmal')
    if (wpm > 320 || wpm < 40) {
      write(
        help,
        'Die Zeit liegt außerhalb des Bereichs von 40 bis 320 Wörtern pro Minute. Lies den ganzen Absatz und stoppe direkt danach.'
      )
      focus(control)
      return
    }
    this.rate = wpm
    control.classList.remove('primary')
    const durationText = this.source.words.length
      ? ' Das Skript dauert damit ungefähr ' +
        timecode(duration(this.source, wpm), true) +
        ' inklusive fester Pausen.'
      : ''
    write(help, 'Gemessenes Tempo · ' + wpm + ' Wörter pro Minute.' + durationText)
    $('trial-use').hidden = false
    focus($('trial-use'))
    $('trial-use').scrollIntoView({ block: 'nearest' })
  }
}
