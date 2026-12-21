import { clamp, timecode, upper } from './model.js'
import { makeLayout } from './lines.js'
import { ic, str, button, b, query, write, setRange, rename, selectButton } from './ui.js'

function rate() {
  return `<div class="pace">
 ${b('slower', 'Langsamer', 'minus', { hint: 'Langsamer (−)' })}
 <button type="button" class="pace-value" data-action="pace" aria-label="Lesetempo einstellen" title="Lesetempo einstellen"><strong class="speed">130</strong> <small>W/min</small></button>
 ${b('faster', 'Schneller', 'plus', { hint: 'Schneller (+)' })}</div>`
}
const back = (forward) =>
  `<button type="button" class="btn icon five" aria-label="5 Sekunden ${forward ? 'vor' : 'zurück'}" title="5 Sekunden ${forward ? 'vor (→)' : 'zurück (←)'}" data-action="${forward ? 'ahead' : 'back'}">${ic('rotate-ccw', 25)}<span aria-hidden="true">5</span></button>`
export function deckTemplate(compact = false) {
  return `<div class="deck${compact ? ' pop' : ''}" data-palette="night">
 <div class="window-body">
 <div class="typeboard" aria-hidden="true">
    <span class="band" aria-hidden="true"></span>
    <span class="cue-arrow" aria-hidden="true"></span>
    <span class="scroll" aria-hidden="true"><span class="paper"></span></span>
 </div>
 <button class="surface" type="button" data-action="surface" aria-label="Leselauf starten"></button>
 <div class="speechtext sr" role="region" aria-label="Sprechtext"></div>
 <div class="stage-head">
   ${
     compact
       ? '<h1 class="stage-name"></h1>'
       : `<button class="btn chapter" data-action="chapters" type="button" aria-haspopup="dialog">${ic('flag', 16)}<span></span>${ic('chevron-down', 15)}</button>`
   }
   <div class="signals"><div class="cue-msg" hidden></div><div class="cue-note" hidden></div></div>
   <div class="live-tools">
     <span class="light" role="status" aria-atomic="true"></span>
     ${b('disarm', 'Mikrofon ausschalten', 'mic', { kind: 'voiceicon', extra: 'hidden' })}
     ${compact ? b('detach', 'Lesefenster schließen', 'x') : b('focus', 'Bedienelemente ausblenden', 'focus', { hint: 'Nur Text (F)' })}
   </div>
 </div>
 <div class="countdown" hidden></div>
 <div class="reading-empty" hidden>${ic('notebook-pen', 34)}<strong>Noch kein Sprechtext</strong>${compact ? 'Gib im Hauptfenster einen Text ein.' : button('edit', 'Text schreiben', 'pencil', { kind: 'accent' })}</div>
 </div>
 ${compact ? `<div class="quick-pace" hidden role="group" aria-label="Lesetempo"><label for="p-rate">Tempo <span></span></label><input id="p-rate" type="range" min="40" max="320" step="1" value="130">${b('close-tempo', 'Tempo schließen', 'check')}</div>` : ''}
 <div class="console">
   <div class="timeline"><span class="elapsed">00:00</span>
      <div class="track"><div class="flags" aria-hidden="true"></div>
        <input class="seek" aria-label="Leseposition" type="range" min="0" max="1" value="0" step="any">
      </div>
      <button type="button" class="total" data-action="total" aria-label="Restzeit anzeigen" title="Zwischen Gesamtdauer und Restzeit wechseln">00:00</button>
   </div>
   <div class="transport">
    <div class="left-slot">${rate()}</div>
    <div class="buttons-play">
     ${b('previous', 'Vorherige Marke', 'skip-back', { kind: 'chapter-step', size: 22, hint: 'Vorherige Marke (Bild auf)' })}
     ${back(false)}
     ${b('play', 'Leselauf starten', 'play', { kind: 'run', size: 29, hint: 'Leselauf starten (Leertaste)' })}
     ${back(true)}
     ${b('next', 'Nächste Marke', 'skip-forward', { kind: 'chapter-step', size: 22, hint: 'Nächste Marke (Bild ab)' })}
    </div>
    <div class="right-slot">
     ${
       compact
         ? b('small', 'Schrift verkleinern', 'minus') + b('big', 'Schrift vergrößern', 'plus')
         : b('home', 'Zum Anfang', 'arrow-up-from-line', { hint: 'Zum Anfang (Pos1)' }) +
           b('mirror', 'Horizontal spiegeln', 'flip-vertical-2', { hint: 'Text horizontal spiegeln (M)' }) +
           b('options', 'Anzeige und Tempo', 'sliders-horizontal', {
             extra: 'aria-expanded="false"',
             kind: 'appearance'
           })
     }
    </div>
   </div>
 </div></div>`
}
const labels = {
  idle: 'Bereit',
  paused: 'Pausiert',
  end: 'Am Ende',
  stop: 'Stopp',
  request: 'Mikrofon …',
  play: 'Läuft',
  count: 'Vorlauf'
}
export class Reader {
  constructor(container, player, actions, compact = false) {
    this.host = container
    this.doc = container.ownerDocument
    this.win = this.doc.defaultView
    this.player = player
    this.actions = actions
    this.compact = compact
    this.host.innerHTML = deckTemplate(compact)
    this.nodes = Object.fromEntries(
      'deck surface speechtext band scroll paper cue-arrow chapter stage-head stage-name light speed quick-pace cue-msg countdown cue-note elapsed total seek flags run voiceicon reading-empty window-body console'
        .split(' ')
        .map((s) => [s, query('.' + s, container)])
    )
    this.controls = Object.fromEntries(
      [...container.querySelectorAll('[data-action]')].map((btn) => [btn.dataset.action, btn])
    )
    this.track = new Map()
    this.drag = null
    this.signature = ''
    this.lastTime = 0
    this.handlers = new this.win.AbortController()
    this.suppress = 0
    this.bind()
    const Obs = this.win.ResizeObserver || ResizeObserver
    this.observer = new Obs(() => this.layout())
    this.observer.observe(this.nodes.surface)
    this.observer.observe(this.nodes.console)
    this.layout()
  }
  destroy() {
    this.handlers.abort()
    this.observer.disconnect()
    this.win.clearTimeout(this.hideTimer)
    this.track.clear()
  }
  bind() {
    const { deck, surface, seek } = this.nodes
    const on = (node, kind, fn, opts = {}) =>
      node.addEventListener(kind, fn, { ...opts, signal: this.handlers.signal })
    if (this.compact) {
      this.controls.pace.setAttribute('aria-expanded', 'false')
      const rate = query('#p-rate', deck)
      on(rate, 'input', () => this.actions('adjust-pace', rate, this))
      on(deck, 'focusout', () => {
        this.win.setTimeout(() => {
          if (
            this.hasTempo &&
            !this.nodes['quick-pace'].contains(this.doc.activeElement) &&
            this.controls.pace !== this.doc.activeElement
          )
            this.popTempo(false, false)
        }, 0)
      })
    }
    on(seek, 'input', () => this.player.seek(Number(seek.value)))
    on(seek, 'keydown', (e) => {
      if (
        ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(
          e.key
        )
      ) {
        e.preventDefault()
        e.stopPropagation()
        const value = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[
          e.key
        ]
        this.player.seek(
          e.key === 'Home' ? 0 : e.key === 'End' ? this.player.tl.total : this.player.time + value
        )
      }
    })
    on(
      surface,
      'wheel',
      (e) => {
        if (e.ctrlKey || !this.plan || !e.deltaY || !this.player.tl.source.words.length) return
        e.preventDefault()
        this.seekPixel(
          this.plan.position(this.player.time) +
            (this.player.prefs.mirrorY ? -1 : 1) *
              e.deltaY *
              (e.deltaMode === 1 ? this.plan.height : e.deltaMode === 2 ? this.plan.h : 1)
        )
      },
      { passive: false }
    )
    on(surface, 'pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || !this.plan) return
      this.suppress = 0
      this.drag = {
        id: e.pointerId,
        start: e.clientY,
        y: this.plan.position(this.player.time),
        moved: false
      }
      try {
        surface.setPointerCapture(e.pointerId)
      } catch {}
    })
    on(surface, 'pointermove', (e) => {
      const d = this.drag
      if (!d || e.pointerId !== d.id) return
      const dy = d.start - e.clientY
      if (!d.moved && Math.abs(dy) < 5) return
      d.moved = true
      this.seekPixel(d.y + (this.player.prefs.mirrorY ? -dy : dy))
    })
    const finish = (e) => {
      if (e.pointerId !== this.drag?.id) return
      if (this.drag.moved) this.suppress = performance.now() + 800
      this.drag = null
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) on(surface, name, finish)
    on(deck, 'click', (e) => {
      const el = e.target.closest('button[data-action]')
      if (!el) return
      e.stopPropagation()
      if (el === surface && e.detail > 0 && this.suppress > performance.now()) {
        this.suppress = 0
        return
      }
      this.actions(el.dataset.action, el, this)
    })
    on(deck, 'pointermove', () => this.showTools())
    on(deck, 'keydown', () => this.showTools())
    on(deck, 'focusin', (e) => {
      if (e.target.matches(':focus-visible')) this.showTools()
    })
  }
  get hasTempo() {
    return this.compact && !this.nodes['quick-pace'].hidden
  }
  popTempo(show = !this.hasTempo, focusIt = true) {
    const menu = this.nodes['quick-pace']
    if (!menu) return
    menu.hidden = !show
    this.controls.pace.setAttribute('aria-expanded', String(show))
    if (focusIt) (show ? query('#p-rate', menu) : this.controls.pace).focus({ preventScroll: true })
    this.showTools()
  }
  showTools() {
    const d = this.nodes.deck
    d.classList.remove('quiet')
    this.win.clearTimeout(this.hideTimer)
    if (d.closest('.focus-shell') || this.compact) {
      this.hideTimer = this.win.setTimeout(() => {
        if (
          !this.win.closed &&
          this.player.moving &&
          !this.hasTempo &&
          !this.host.querySelector('.console :focus-visible,.live-tools :focus-visible')
        )
          d.classList.add('quiet')
      }, 1900)
    }
  }
  seekPixel(y) {
    const g = this.plan
    if (!g || !g.rows.length) return
    this.player.seek(y < 0 ? 0 : y > g.rows.at(-1).y + g.height * 0.55 ? this.player.tl.total : g.clock(y))
  }
  step(delta) {
    const g = this.plan
    if (!g?.rows.length) return
    const i = g.index(g.position(this.player.time)) + delta
    this.player.seek(i < 0 ? 0 : i >= g.rows.length ? this.player.tl.total : g.rows[i].time)
  }
  layout() {
    const n = this.nodes,
      { tl, prefs: s } = this.player
    if (!tl || this.win.closed) return
    if (this.lastSource !== tl.source) {
      this.lastSource = tl.source
      write(n.speechtext, tl.speech.map((p) => p.tokens.map((t) => t.value).join(' ')).join('\n\n'))
    }
    const overlay =
      this.win.getComputedStyle(n.console).position === 'absolute' ? n.console.offsetHeight : 0
    const head = n['stage-head']
    const visibleHeight = n.surface.clientHeight
    n.deck.classList.toggle('narrow', n.surface.clientWidth < 540)
    n.deck.classList.toggle('short', visibleHeight < 260)
    n.deck.classList.toggle('tiny', visibleHeight < 156)
    const plan = makeLayout(n.surface, s, tl, head.offsetHeight, overlay)
    if (!plan) return
    this.plan = plan
    n.deck.dataset.palette = s.contrast
    const { style } = n.deck
    n.deck.classList.toggle('low-head', plan.lowHead)
    style.setProperty('--tools-bottom', overlay + 'px')
    for (const [key, v] of Object.entries({
      axis: plan.guide,
      indent: plan.x,
      lh: plan.height,
      fs: plan.px
    }))
      style.setProperty('--' + key, v + 'px')
    style.setProperty('--typeface', plan.family)
    style.setProperty('--thickness', plan.weight)
    style.setProperty('--edge', s.align)
    n.deck.classList.toggle('dim', s.dim)
    n.deck.classList.toggle('guides', s.guide)
    const top = plan.lowHead ? 0 : head.offsetHeight
    const bottom = overlay + (plan.lowHead ? head.offsetHeight + 4 : 0)
    style.setProperty('--cut-top', top + 'px')
    style.setProperty('--cut-bottom', bottom + 'px')
    const fade = (side, room) => {
      style.setProperty(
        '--fade-' + side,
        Math.round(clamp(room - plan.height * 0.62, 0, Math.min(66, plan.h * 0.105))) + 'px'
      )
    }
    fade('top', plan.guide - top)
    fade('bottom', plan.h - plan.guide - bottom)
    n.scroll.style.transform = `scale(${s.mirrorX ? -1 : 1},${s.mirrorY ? -1 : 1})`
    selectButton(this.controls.mirror, s.mirrorX)
    n.paper.replaceChildren()
    this.track.clear()
    this.front = -1
    this.origin = 0
    const empty = !tl.source.words.length
    n.surface.disabled = empty
    n['reading-empty'].hidden = !empty
    n.deck.classList.toggle('empty', empty)
    n.seek.max = tl.total || 1
    n.seek.disabled = empty
    for (const name of ['play', 'previous', 'next', 'ahead', 'back', 'home', 'chapters']) {
      if (this.controls[name]) this.controls[name].disabled = empty
    }
    const jump = tl.markers.length > 0 ? 'Marke' : 'Absatz'
    rename(this.controls.previous, (jump === 'Marke' ? 'Vorherige ' : 'Vorheriger ') + jump)
    rename(this.controls.next, (jump === 'Marke' ? 'Nächste ' : 'Nächster ') + jump)
    n.flags.replaceChildren()
    const cues = tl.events.filter((e) => e.type === 'marker' || e.type === 'stop')
    const stride = Math.max(1, Math.ceil(cues.length / 140))
    for (let i = 0; i < cues.length; i += stride) {
      const item = cues[i]
      if (item.start <= 0 || item.start >= tl.total) continue
      const tick = this.doc.createElement('i')
      tick.className = item.type
      tick.style.left = (item.start / tl.total) * 100 + '%'
      n.flags.append(tick)
    }
    this.signature = ''
    this.paint(true)
  }
  draw(time) {
    const g = this.plan
    if (!g?.rows.length) return
    const y = g.position(time)
    if (this.lastY === y && this.front !== -1) return
    this.lastY = y
    const center = g.index(y)
    // Keep CSS coordinates small even in unusually long scripts.
    if (Math.abs(y - this.origin) > 8192) {
      this.origin = Math.floor(y)
      for (const [idx, node] of this.track) node.style.top = g.rows[idx].y - this.origin + 'px'
    }
    const displacement =
      (this.player.prefs.mirrorY ? g.h - g.guide : g.guide) - g.height / 2 - (y - this.origin)
    this.nodes.paper.style.transform = 'translate3d(0,' + displacement.toFixed(2) + 'px,0)'
    if (center === this.front) return
    this.front = center
    const span = Math.ceil(g.h / g.height) + 2
    const min = Math.max(0, center - span),
      max = Math.min(g.rows.length - 1, center + span)
    for (const [key, node] of this.track)
      if (key < min || key > max) {
        node.remove()
        this.track.delete(key)
      }
    for (let i = min; i <= max; i++) {
      let node = this.track.get(i)
      const row = g.rows[i]
      if (!node) {
        node = this.doc.createElement('span')
        node.className = 'reader-line'
        node.style.top = row.y - this.origin + 'px'
        node.dataset.line = i
        node.innerHTML = row.content
          .map((v) => (v.accent ? '<em>' + str(v.text) + '</em>' : str(v.text)))
          .join(' ')
        this.nodes.paper.append(node)
        this.track.set(i, node)
        if (node.scrollWidth > node.clientWidth + 1 && node.scrollWidth > 0)
          node.style.fontSize = Math.max(1, (g.px * (node.clientWidth - 1)) / node.scrollWidth) + 'px'
      }
      node.className =
        i === center ? 'reader-line current' : i < center ? 'reader-line spoken' : 'reader-line'
    }
  }
  paint(force = false) {
    const n = this.nodes,
      p = this.player,
      tl = p.tl
    if (!this.plan || !tl || this.win.closed) return
    this.draw(p.time)
    const seg = tl.segment(p.time),
      mark = tl.marker(p.time)
    const pause = seg?.type === 'pause' && p.time < tl.total
    const status =
      p.state === 'play' && p.waiting
        ? 'Hört zu'
        : p.state === 'play' && pause
          ? 'Regiepause'
          : labels[p.state]
    const sec = Math.floor(p.time)
    const remaining = this.remaining
    const recent = tl.hints[upper(tl.hints, p.time + 1e-8, 'start') - 1]
    const note =
      recent &&
      p.time - recent.start < 4 &&
      p.prefs.showNotes &&
      p.state !== 'end' &&
      (!mark || recent.offset >= mark.offset)
    const atStart = p.time <= 1e-7,
      atEnd = p.time >= tl.total - 1e-7
    const visualKey = [
      p.state,
      status,
      p.arm,
      tl.wpm,
      mark?.offset,
      remaining,
      sec,
      Math.ceil(p.remaining),
      note ? recent.offset : '',
      atStart,
      atEnd
    ].join('/')
    const transition = visualKey !== this.signature
    if (transition || force) {
      this.signature = visualKey
      if (n.chapter) {
        const label = mark?.name || 'Abschnitte'
        write(query('span', n.chapter), label)
        rename(n.chapter, 'Abschnitte · ' + label)
      }
      write(n.light, status)
      write(n.speed, tl.wpm)
      if (this.compact) {
        const pop = n['quick-pace']
        write(query('label span', pop), tl.wpm + ' W/min')
        setRange(query('#p-rate', pop), tl.wpm, tl.wpm + ' Wörter pro Minute')
      }
      n.deck.dataset.state = p.state
      n.deck.classList.toggle('armed', p.arm)
      n.voiceicon.hidden = !p.arm
      if (p.arm) rename(n.voiceicon, p.moving ? 'Mikrofon ausschalten' : 'Sprechpausen ausschalten')
      n.countdown.hidden = p.state !== 'count'
      write(n.countdown, Math.max(1, Math.ceil(p.remaining)))
      const buttonName = p.moving
        ? p.state === 'play'
          ? 'Leselauf pausieren'
          : 'Start abbrechen'
        : p.state === 'end'
          ? 'Von vorn starten'
          : p.time
            ? 'Weiterlesen'
            : 'Leselauf starten'
      const symbol = p.moving ? 'pause' : p.state === 'end' ? 'rotate-ccw' : 'play'
      if (n.run.dataset.symbol !== symbol) {
        n.run.dataset.symbol = symbol
        n.run.innerHTML = ic(symbol, 29)
        this.showTools()
      }
      rename(n.run, buttonName, buttonName + ' (Leertaste)')
      rename(
        n.surface,
        buttonName + ' · zum Verschieben ziehen',
        'Klicken zum Starten oder Pausieren, ziehen zum Blättern'
      )
      if (!p.moving) n.deck.classList.remove('quiet')
      write(n.elapsed, timecode(p.time, atEnd))
      write(n.total, (remaining ? '−' : '') + timecode(remaining ? tl.total - p.time : tl.total, true))
      const switchTime = remaining ? 'Gesamtdauer anzeigen' : 'Restzeit anzeigen'
      rename(n.total, n.total.textContent + ' · ' + switchTime, switchTime)
      n.seek.setAttribute('aria-valuetext', timecode(p.time) + ' von ' + timecode(tl.total, true))
      for (const key of ['home', 'back', 'previous', 'ahead', 'next']) {
        const ctl = this.controls[key]
        if (ctl)
          ctl.disabled = !tl.source.words.length || (['ahead', 'next'].includes(key) ? atEnd : atStart)
      }
      const label = tl.wpm + ' W/min · Lesetempo einstellen'
      rename(this.controls.pace, label)
      n['cue-note'].hidden = !note
      if (note) write(n['cue-note'], recent.name)
      this.controls.slower.disabled = tl.wpm <= 40
      this.controls.faster.disabled = tl.wpm >= 320
      if (this.controls.small) {
        this.controls.small.disabled = p.prefs.size <= 16
        this.controls.big.disabled = p.prefs.size >= 112
        rename(this.controls.small, 'Schrift verkleinern · ' + p.prefs.size + ' px')
        rename(this.controls.big, 'Schrift vergrößern · ' + p.prefs.size + ' px')
      }
    }
    const msg =
      p.state === 'stop'
        ? 'Stopp · Weiter mit ▶'
        : p.state === 'end'
          ? 'Skript zu Ende'
          : p.state === 'request'
            ? 'Mikrofonzugriff bestätigen'
            : p.state === 'play' && p.waiting
              ? 'Wartet auf deine Stimme'
              : pause
                ? 'Pause · ' + Math.ceil(seg.end - p.time) + ' s'
                : ''
    if (n['cue-msg'].hidden !== !msg) n['cue-msg'].hidden = !msg
    if (msg) write(n['cue-msg'], msg)
    if (transition || force || !p.moving || performance.now() - this.lastTime > 75) {
      setRange(n.seek, p.time)
      this.lastTime = performance.now()
    }
  }
}
