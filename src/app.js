import { Rehearsal } from './rehearsal.js'
import { TextChanges } from './undo.js'
import { Library, sys } from './storage.js'
import {
  parse,
  targetRate,
  displayTitle,
  cleanTitle,
  normalized,
  originalBreaks,
  settings,
  defaults,
  duration,
  timecode,
  formatCount,
  upper,
  offsetForChapter,
  reanchor,
  MAX_BODY
} from './model.js'
import { download, textDownload, backup, readFiles } from './files.js'
import { Reader } from './reader.js'
import { Transport, supportsVoice } from './transport.js'
import { Companion, supportsFloat } from './companion.js'
import {
  $,
  query as q,
  all,
  write,
  ic,
  button,
  b,
  github,
  str,
  rename,
  selectButton,
  dateLabel,
  range,
  field,
  setRange,
  focus,
  tell,
  announce,
  editing
} from './ui.js'
import {
  shell,
  settingsPane,
  item,
  aboutReader,
  instructions,
  help,
  voicePane,
  privatePane
} from './views.js'

const narrow = matchMedia('(max-width: 899px)')
const fullElement = () => document.fullscreenElement || document.webkitFullscreenElement
const canFull = () =>
  Boolean(
    (document.fullscreenEnabled && document.documentElement.requestFullscreen) ||
    (document.webkitFullscreenEnabled && document.documentElement.webkitRequestFullscreen)
  )
const kindError = (e) =>
  e instanceof DOMException
    ? 'Die Aktion ist fehlgeschlagen. Prüfe den freien Speicher und die Browserberechtigungen.'
    : e?.message || 'Diese Aktion ist im aktuellen Browser nicht möglich.'
const shortLabel = (n) => formatCount(n, 'Wort', 'Wörter')
const findButton = (action, scope = document) => q('[data-action="' + action + '"]', scope)
const concatTitles = (n, label) => cleanTitle((n || 'Ohne Titel').slice(0, 98) + ' · ' + label)
const saveText = 'Lokal gespeichert'
const dateStamp = () => new Date().toISOString().slice(0, 10)
const modeClasses = ['library', 'edit', 'read', 'options']

class App {
  constructor() {
    this.book = new Library((kind, payload) => this.libraryEvent(kind, payload))
    this.prefs = settings(sys.read('options'))
    this.views = {
      view: 'read',
      screen: 'read',
      shelf: sys.read('shelf') !== false,
      panel: false,
      stars: false,
      focus: false
    }
    this.times = new Map()
    this.changes = new TextChanges()
    this.sessionEdits = false
    this.locked = false
    this.failed = false
    this.sheet = $('sheet')
    this.player = new Transport(this.prefs, {
      window: () =>
        this.popup.visible ? this.popup.window : document.visibilityState === 'hidden' ? null : window,
      warn: (s) => this.message(s),
      layout: () => this.layout(),
      update: (force) => this.paint(force)
    })
    this.popup = new Companion(this.player, {
      actions: (action, el, v) => this.dispatch(action, el, v),
      key: (e, pop) => this.key(e, pop),
      error: (s) => this.message(s),
      change: (on) => this.popupChange(on)
    })
  }
  get cur() {
    return this.book.get(this.active)
  }
  get tl() {
    return this.player.tl
  }
  async init() {
    await this.book.open()
    const key = sys.read('selected')
    const first =
      this.book.records.find((d) => !d.trash && d.id === key) || this.book.records.find((d) => !d.trash)
    $('app').innerHTML = shell()
    this.root = q('.workspace')
    this.title = $('title')
    this.input = $('body')
    this.input.maxLength = MAX_BODY
    this.player.load(parse(''))
    this.reader = new Reader($('stage'), this.player, (...args) => this.dispatch(...args))
    this.initOptions()
    this.bind()
    this.choose(first?.id)
    this.refreshStatus()
    this.orphans = this.book.recoverable()
    this.alerts()
  }
  initOptions() {
    $('options').innerHTML = settingsPane(this.prefs)
    this.syncOptions()
  }
  setView(screen, requestFocus = false) {
    if (!modeClasses.includes(screen)) return
    const v = this.views
    this.plain(false)
    if (this.cur && this.views.view === 'edit') this.refreshText()
    if (screen === 'edit' || screen === 'library') {
      if (this.player.moving) this.player.pause()
      if (screen === 'edit' && this.popup.open) this.popup.clear()
    }
    if (screen === 'read' || screen === 'edit') v.view = screen
    v.screen = screen
    if (screen === 'options' && !narrow.matches) v.panel = true
    if (!narrow.matches && screen === 'library') v.shelf = true
    this.syncView()
    if (requestFocus) {
      const el =
        screen === 'library'
          ? $('find')
          : screen === 'options'
            ? findButton('close-options')
            : screen === 'edit'
              ? this.input
              : this.reader.nodes.surface
      focus(el)
    }
  }
  syncView() {
    const v = this.views
    const small = narrow.matches
    const display = small ? v.screen : v.view
    const showOptions = small ? v.screen === 'options' : v.panel
    this.root.dataset.view = v.view
    this.root.dataset.screen = display
    const scene = v.focus
      ? displayTitle(this.cur)
      : display === 'library'
        ? 'Skriptbibliothek'
        : display === 'options'
          ? 'Leseeinstellungen'
          : ''
    $('area-title').hidden = !scene
    write($('area-title'), scene)
    this.root.classList.toggle('no-library', !v.shelf)
    this.root.classList.toggle('panel', showOptions)
    this.root.classList.toggle('focus-shell', v.focus)
    this.root.classList.toggle('nothing', !this.cur)
    $('vacant').hidden = !!this.cur
    for (const btn of all('.chooser button,.mobile button')) {
      if (btn.dataset.action === display) btn.setAttribute('aria-current', 'page')
      else btn.removeAttribute('aria-current')
    }
    const opts = this.reader.controls.options
    opts.setAttribute('aria-expanded', String(showOptions))
    selectButton(opts, showOptions)
    rename(opts, showOptions ? 'Optionen schließen' : 'Anzeige und Tempo')
    const f = this.reader.controls.focus
    selectButton(f, v.focus)
    rename(
      f,
      v.focus ? 'Bedienelemente einblenden' : 'Bedienelemente ausblenden',
      v.focus ? 'Bedienelemente einblenden (F)' : 'Nur Text (F)'
    )
    f.innerHTML = ic(v.focus ? 'shrink' : 'focus')
    const windowBtn = findButton('window', $('main'))
    windowBtn.disabled = !this.cur
    const full = findButton('full')
    full.hidden = !canFull()
    full.disabled = !this.cur
    const active = !!fullElement()
    rename(full, active ? 'Vollbild beenden' : 'Vollbild', active ? 'Vollbild beenden (V)' : 'Vollbild (V)')
    full.innerHTML = ic(active ? 'minimize' : 'maximize')
    if (!this.cur && this.popup.open) this.popup.clear()
    this.layout()
    this.paint(true)
  }
  plain(on) {
    if (this.views.focus === on) return
    this.views.focus = on
    if (on) {
      this.views.view = 'read'
      this.views.screen = 'read'
      this.reader.showTools()
    }
    this.syncView()
    this.reader.showTools()
    if (on) this.reader.nodes.surface.focus({ preventScroll: true })
  }
  async full() {
    if (!canFull()) return this.plain(!this.views.focus)
    try {
      if (fullElement()) {
        if (document.exitFullscreen) await document.exitFullscreen()
        else document.webkitExitFullscreen()
      } else {
        this.setView('read')
        if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
        else document.documentElement.webkitRequestFullscreen()
        this.plain(true)
      }
    } catch {
      this.plain(true)
      tell('Vollbild ist nicht verfügbar. Der Modus „Nur Text“ ist aktiv.')
    }
  }
  popupChange(on) {
    const btn = findButton('window', $('main'))
    btn.classList.toggle('open', on)
    rename(btn, on ? 'Lesefenster verwalten' : 'Lesefenster')
    write(q('span', btn), on ? 'Fenster aktiv' : 'Lesefenster')
    this.popup.title(displayTitle(this.cur))
    if (!on) tell('Lesefenster geschlossen')
  }
  choose(key, mode = 'read', focusTitle = false) {
    this.persist()
    if (this.player.moving) this.player.pause()
    if (this.popup.open) this.popup.clear()
    const doc = this.book.get(key)
    this.active = doc?.id
    this.edited = null
    this.editedText = null
    this.resetChanges()
    this.conflicted = false
    this.remoteWaiting = false
    this.selection = null
    sys.write('selected', this.active || '')
    this.root.classList.toggle('nothing', !doc)
    this.input.value = normalized(doc?.body || '')
    this.title.value = doc?.title || ''
    this.input.setSelectionRange(0, 0)
    this.input.scrollTop = 0
    this.player.load(parse(this.input.value))
    this.positionDirty = false
    this.lastWrite = performance.now()
    this.take = doc ? sys.read('take.' + key) : null
    const saved = doc ? sys.read('pos.' + key) : null
    if (
      doc &&
      saved?.rev === doc.rev &&
      saved.anchor &&
      !saved.anchor.finish &&
      this.tl.source.words.length
    ) {
      this.player.time = this.tl.restore(saved.anchor)
      if (this.player.time > 0) this.player.state = 'paused'
    }
    this.headline()
    this.list()
    this.setView(mode)
    this.alerts()
    if (focusTitle) {
      focus(this.title)
      this.title.select()
    }
  }
  persist(force = false) {
    clearTimeout(this.storeSeek)
    if (!this.cur || !this.tl || (!force && !this.positionDirty)) return
    const a = this.tl.anchor(this.player.time)
    if (!this.book.sessionOnly) sys.write('pos.' + this.active, { anchor: a, rev: this.cur.rev })
    this.lastWrite = performance.now()
    this.positionDirty = false
  }
  layout() {
    this.reader?.layout()
    this.popup.reader?.layout()
    this.sizeHint()
  }
  sizeHint() {
    const current = this.reader?.plan
    if (!$('effective')) return
    const requested =
      this.prefs.size * (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1)
    const display =
      current &&
      current.px + 0.5 < requested &&
      this.views.view === 'read' &&
      current.w === $('stage').clientWidth
    write(
      $('effective'),
      display
        ? 'Im Hauptfenster auf ' + Math.round(current.px) + ' px angepasst.'
        : 'Schmale Lesefenster skalieren die Schrift mit.'
    )
  }
  paint(force = false) {
    if (!this.reader) return
    this.reader.paint(force)
    this.popup.reader?.paint(force)
    if (this.wasArmed !== this.player.arm) {
      this.wasArmed = this.player.arm
      this.syncOptions()
    }
    if (this.clockState !== this.player.state) {
      this.clockState = this.player.state
      if (this.clockState === 'stop' || this.clockState === 'end')
        announce(
          this.clockState === 'end' ? 'Am Ende des Skripts.' : 'Stopp. Mit der Leertaste fortsetzen.'
        )
    }
    if (this.lastPosition !== this.player.time) {
      this.lastPosition = this.player.time
      this.positionDirty = true
      if (this.player.moving) {
        if (performance.now() - this.lastWrite > 1600) this.persist()
      } else {
        clearTimeout(this.storeSeek)
        this.storeSeek = setTimeout(() => this.persist(), 180)
      }
    }
  }
  headline() {
    const d = this.cur,
      src = this.tl.source
    write($('current-title'), d ? displayTitle(d) : 'Leselicht')
    const count = shortLabel(src.words.length)
    const info = count + ' · ' + timecode(this.tl.total, true)
    write($('subtitle'), d ? info : 'Teleprompter')
    write($('word-stats'), info)
    findButton('here').disabled = !src.words.length
    this.popup.title(displayTitle(d))
    document.title = (d ? displayTitle(d) + ' · ' : '') + 'Leselicht'
  }
  list() {
    const term = $('find').value.trim().toLocaleLowerCase('de')
    const rows = this.book.records.filter(
      (d) =>
        !d.trash &&
        (!this.views.stars || d.star) &&
        (!term ||
          (d.title + '\n' + d.body).toLocaleLowerCase('de').includes(term) ||
          d.body.replaceAll('**', '').toLocaleLowerCase('de').includes(term))
    )
    const list = q('.documents')
    const focused = list.contains(document.activeElement) ? document.activeElement?.dataset.key : null
    const star = findButton('favourites')
    selectButton(star, this.views.stars)
    rename(star, this.views.stars ? 'Alle Skripte anzeigen' : 'Nur Favoriten anzeigen')
    write($('collection'), (this.views.stars ? 'Favoriten' : 'Skripte') + ' · ' + rows.length)
    list.innerHTML =
      rows
        .map((d) => {
          let info = this.times.get(d.id)
          if (!info || info.body !== d.body || info.rate !== this.prefs.wpm) {
            const src =
              d.id === this.active && this.tl.source.body === normalized(d.body)
                ? this.tl.source
                : parse(d.body)
            info = {
              body: d.body,
              rate: this.prefs.wpm,
              dur: timecode(duration(src, this.prefs.wpm), true),
              n: shortLabel(src.words.length)
            }
            this.times.set(d.id, info)
          }
          const selected = d.id === this.active
          return `<div role="listitem" class="docrow${selected ? ' selected' : ''}"><button type="button" class="pick" data-action="pick" data-key="${d.id}" aria-current="${selected ? 'true' : 'false'}" title="${str(displayTitle(d))}">${ic(d.star ? 'star' : 'file-text', 19)}<span><strong>${str(displayTitle(d))}</strong><small>${info.n} · ${info.dur}</small></span></button></div>`
        })
        .join('') ||
      `<div role="listitem" class="empty-note">${term ? 'Keine Treffer' : this.views.stars ? 'Noch keine Favoriten' : 'Noch keine Skripte'}</div>`
    const deleted = this.book.records.filter((d) => d.trash).length
    const trash = findButton('trash')
    const label = deleted ? 'Papierkorb (' + deleted + ')' : 'Papierkorb'
    write(q('span', trash), label)
    rename(trash, label)
    if (focused) focus(q('[data-key="' + focused + '"]', list))
  }
  libraryEvent(type, payload) {
    if (type === 'dirty' || type === 'added') this.sessionEdits = true
    if (type === 'external') {
      this.syncSoon()
      return
    }
    if (type === 'conflict') {
      if (payload.from === this.active) {
        this.active = payload.to
        sys.write('selected', this.active)
        this.title.value = this.cur.title
        this.headline()
      }
      this.conflicted = true
      this.list()
      this.alerts()
      return
    }
    if (type === 'failure') {
      this.failed = true
      this.alerts()
    }
    if (type === 'saved') {
      this.failed = false
      this.alerts()
      this.list()
      if (payload === this.active) this.persist(true)
    }
    this.refreshStatus()
  }
  refreshStatus() {
    if (!this.root) return
    const text = this.book.sessionOnly
      ? 'Nur in diesem Tab'
      : this.failed
        ? 'Datei sichern'
        : this.book.pend.size
          ? 'Speichert …'
          : saveText
    const ahead =
      this.book.sessionOnly || this.failed
        ? 'circle-alert'
        : this.book.pend.size
          ? 'clock-3'
          : 'circle-check'
    $('saved').innerHTML = ic(ahead, 15) + '<span>' + text + '</span>'
    write($('save-hint'), text)
  }
  alerts() {
    if (!this.root) return
    const warning = $('alert')
    const action = (act, title) => button(act, title, '', { kind: 'alert-action' })
    let content = ''
    if (this.failed)
      content =
        'Speichern fehlgeschlagen. Sichere deinen Text als Datei.' +
        action('download', 'Text sichern') +
        action('retry', 'Erneut versuchen')
    else if (this.book.sessionOnly)
      content =
        'Kein dauerhafter Browserspeicher. Sichere vor dem Schließen eine Datei.' +
        action('backup', 'Sichern')
    else if (this.conflicted)
      content =
        'Parallel bearbeitet. Beide Fassungen sind in der Bibliothek.' + action('acknowledge', 'Verstanden')
    else if (this.remoteWaiting)
      content =
        'Andere Fassung verfügbar. Der laufende Text bleibt unverändert.' +
        action('refresh', 'Aktualisieren')
    else if (this.orphans?.length)
      content =
        'Ungesicherte Entwürfe gefunden.' + action('recover', 'Entwürfe prüfen') + action('later', 'Später')
    if (this.alertContent !== content) {
      this.alertContent = content
      warning.innerHTML = content
    }
    warning.hidden = !content
  }
  syncSoon() {
    clearTimeout(this.externalTimer)
    this.externalTimer = setTimeout(() => this.sync(), 45)
  }
  async sync(accept = false) {
    if (this.syncing || this.book.pend.size || this.locked || this.sheet.open || document.hidden) return
    if (!accept && this.remoteWaiting && (this.player.moving || this.composing || this.popup.open)) return
    this.syncing = true
    try {
      const data = await this.book.changed()
      if (!data || this.book.pend.size || this.locked || this.sheet.open) return
      const before = this.cur,
        after = data.docs.find((d) => d.id === this.active && !d.trash)
      const change = before?.rev !== after?.rev
      if (change && !accept && (this.player.moving || this.composing || this.popup.open)) {
        this.remoteWaiting = true
        this.alerts()
        return
      }
      this.remoteWaiting = false
      this.book.update(data)
      if (change) {
        if (after) {
          const prev = normalized(before?.body || ''),
            next = normalized(after.body)
          const [lo, hi] = [this.input.selectionStart, this.input.selectionEnd]
          if (this.title.value !== after.title) this.title.value = after.title
          if (this.input.value !== next) {
            this.resetChanges()
            this.input.value = next
            this.input.setSelectionRange(
              reanchor({ n: lo }, prev, next).n,
              reanchor({ n: hi }, prev, next).n
            )
            this.refreshText()
          }
          this.headline()
          this.take = sys.read('take.' + this.active)
          if (!accept) tell('Änderungen aus dem anderen Fenster übernommen')
        } else this.choose(this.book.records.find((d) => !d.trash)?.id)
      } else if (!this.cur && this.book.records.some((d) => !d.trash))
        this.choose(this.book.records.find((d) => !d.trash)?.id)
      this.alerts()
      this.list()
    } catch {
      this.failed = true
      this.alerts()
      this.refreshStatus()
    } finally {
      this.syncing = false
    }
  }
  refreshText() {
    clearTimeout(this.updateTimer)
    if (!this.cur || this.tl.source.body === this.input.value) {
      this.headline()
      return
    }
    const a = this.tl.anchor(this.player.time)
    const next = reanchor(a, this.tl.source.body, this.input.value)
    if (this.take) {
      this.take = reanchor(this.take, this.tl.source.body, this.input.value)
      sys.write('take.' + this.active, this.take)
    }
    const armed = this.player.arm
    this.player.load(parse(this.input.value))
    this.player.arm = armed
    this.player.time = this.tl.restore(next)
    if (this.player.time > 0) this.player.state = this.player.time >= this.tl.total ? 'end' : 'paused'
    this.headline()
    this.layout()
    this.paint(true)
  }
  resetChanges() {
    this.changes.reset()
    this.beforeInput = null
    this.changeButtons()
  }
  changeButtons() {
    findButton('undo').disabled = !this.changes.back.length
    findButton('redo').disabled = !this.changes.forward.length
  }
  selected() {
    return [this.input.selectionStart, this.input.selectionEnd]
  }
  undoText(forward) {
    if (!this.cur || this.composing) return
    const entry = this.changes.move(forward, this.cur.body, this.selected())
    if (!entry) return
    this.input.value = normalized(entry.body)
    this.input.setSelectionRange(...entry.selection)
    this.beforeInput = null
    this.book.edit(this.active, { body: entry.body })
    this.changeButtons()
    this.refreshText()
    focus(this.input)
  }
  paste(e, value) {
    if (!value || !e.cancelable || this.locked) return
    const area = this.input
    const [a, b] = this.selected()
    const txt = normalized(value)
    if (txt.includes('\x00') || txt.length + area.value.length - (b - a) > MAX_BODY) {
      e.preventDefault()
      this.message(
        txt.includes('\x00')
          ? 'Der Text enthält ungültige Zeichen.'
          : 'Der Text ist zu lang. Füge kleinere Abschnitte ein. Es wurde nichts gekürzt.'
      )
      return
    }
    if (txt.length < 4096) return
    e.preventDefault()
    this.beforeInput = { prior: [a, b], type: 'bulk' }
    area.setRangeText(txt, a, b, 'end')
    this.edit()
  }
  edit() {
    if (!this.cur || this.locked) return
    const text = this.input.value
    const current = this.cur
    // Some engines emit separate input events for every pasted line, all with the final value.
    if (
      current.title === this.title.value &&
      (current.body === text || (this.edited === current && this.editedText === text))
    )
      return
    const body = originalBreaks(current.body, text)
    if (body.length > MAX_BODY) {
      this.input.value = normalized(this.cur.body)
      return this.message('Das Skript hat die Größenbegrenzung erreicht. Teile den Text bitte auf.')
    }
    if (body !== current.body) {
      const [start, end] = this.selected()
      const before = this.beforeInput || { prior: [start, end], type: 'change' }
      this.changes.add(current.body, before.prior, [start, end], before.type)
      this.changeButtons()
    }
    this.beforeInput = null
    this.book.edit(this.active, { title: this.title.value, body })
    this.edited = this.cur
    this.editedText = text
    clearTimeout(this.updateTimer)
    if (this.input.value.length > 20000) this.updateTimer = setTimeout(() => this.refreshText(), 110)
    else this.refreshText()
  }
  insert(kind) {
    const area = this.input,
      { lo, hi } = this.selection || { lo: area.selectionStart, hi: area.selectionEnd }
    this.beforeInput = { prior: [lo, hi], type: 'instruction' }
    let fragment, end
    if (kind === 'bold') {
      const v = area.value.slice(lo, hi) || 'betont'
      if (v.startsWith('**') && v.endsWith('**') && v.length > 4) {
        fragment = v.slice(2, -2)
        end = fragment.length
      } else if (
        lo >= 2 &&
        area.value.slice(lo - 2, lo) === '**' &&
        area.value.slice(hi, hi + 2) === '**'
      ) {
        area.setRangeText(v, lo - 2, hi + 2, 'select')
        focus(area)
        this.edit()
        return
      } else {
        fragment = '**' + v + '**'
        end = v.length + 2
      }
    } else {
      const suffix =
        kind === 'stop'
          ? '[Stopp]'
          : kind === 'break'
            ? '[Pause ' + $('length').value + 's]'
            : kind === 'note'
              ? '[Regie: ' + cleanTitle($('command').value) + ']'
              : '# ' + cleanTitle($('command').value)
      const head = lo && area.value[lo - 1] !== '\n' ? '\n' : ''
      fragment = head + suffix + '\n'
      end = fragment.length
    }
    const right = kind === 'bold' ? hi : lo
    if (area.value.length + fragment.length - (right - lo) > MAX_BODY)
      throw Error('Das Skript ist zu lang.')
    area.setRangeText(fragment, lo, right, 'end')
    const from = lo + (kind === 'bold' ? (fragment.startsWith('**') ? 2 : 0) : end)
    area.setSelectionRange(from, lo + end)
    this.close(false)
    focus(area)
    this.edit()
    this.selection = null
  }
  syncOptions() {
    for (const node of all('[data-setting]')) {
      const key = node.dataset.setting,
        value = this.prefs[key]
      if (node.type === 'checkbox') node.checked = value
      else if (node.type === 'range') {
        const suffix = node.dataset.suffix || ''
        const text = String(value) + suffix
        write($(node.id + '-output'), text)
        setRange(node, value, key === 'wpm' ? value + ' Wörter pro Minute' : text)
      } else if (node.value !== String(value)) node.value = value
    }
    for (const btn of all('[data-action="palette"]'))
      selectButton(btn, btn.dataset.key === this.prefs.contrast)
    for (const btn of all('[data-action="preset"]'))
      selectButton(btn, Number(btn.dataset.key) === this.prefs.wpm)
    const voice = findButton('voice', $('options'))
    if (voice) {
      selectButton(voice, this.player.arm)
      write(q('span', voice), this.player.arm ? 'Sprechpausen an' : 'Sprechpausen')
    }
  }
  changeSetting(key, val) {
    if (!Object.hasOwn(defaults, key)) return
    const proposed = settings({ ...this.prefs, [key]: val })[key]
    if (proposed === this.prefs[key]) return
    if (key === 'wpm') {
      if ($('estimate')) write($('estimate'), 'Für eine Zielzeit erneut berechnen.')
      this.player.speed(proposed)
      this.headline()
      clearTimeout(this.rateList)
      this.rateList = setTimeout(() => this.list(), 140)
      const seconds = (n, w) => (n * 60) / w
      for (const node of all('[data-target]', $('sheet')))
        write(node, timecode(seconds(this.tl.source.words.length, proposed) + this.tl.source.rest, true))
    } else {
      this.prefs[key] = proposed
      if (key === 'keep' && this.player.moving) this.player.acquireLock()
      if (!['countdown', 'keep', 'sensitivity', 'hold', 'repeat'].includes(key)) {
        cancelAnimationFrame(this.relayout)
        this.relayout = requestAnimationFrame(() => this.layout())
      }
    }
    this.syncOptions()
    sys.write('options', this.prefs)
    if (key === 'mirrorX' || key === 'mirrorY')
      tell(
        proposed
          ? key === 'mirrorX'
            ? 'Horizontal gespiegelt'
            : 'Vertikal gespiegelt'
          : 'Spiegelung ausgeschaltet'
      )
  }
  applyOptions(opts) {
    const next = settings(opts)
    Object.assign(this.prefs, next)
    sys.write('options', this.prefs)
    this.player.speed(next.wpm)
    this.syncOptions()
    this.headline()
    this.list()
  }
  message(text) {
    if (this.sheet.open) {
      const err = $('sheet-error')
      write(err, text)
      err.hidden = false
      err.scrollIntoView({ block: 'nearest' })
    } else tell(text)
  }
  close(returnFocus = true) {
    if (this.sheet.open) {
      this.rehearsal?.stop()
      this.rehearsal = null
      this.exportChoice = null
      this.imported = null
      this.sheet.close()
      this.sheet.replaceChildren()
      if (returnFocus) focus(this.invoker)
      this.syncSoon()
    }
    this.invoker = null
    this.lastDialog = ''
    this.selection = null
  }
  dialog(title, content, options = {}) {
    if (this.player.moving && !options.live) this.player.pause()
    if (!this.sheet.open) this.invoker = document.activeElement
    tell('')
    this.lastDialog = options.name || ''
    this.sheet.className = options.kind || ''
    this.sheet.innerHTML = `<div class="sheet-top"><h2 id="sheet-title">${str(title)}</h2>${b('cancel', 'Schließen', 'x')}</div>
    <div class="sheet-body" tabindex="0">${content}<p role="alert" id="sheet-error" hidden></p></div>
    ${options.ok ? `<div class="sheet-bottom">${button('cancel', 'Abbrechen') + button(options.ok, options.label || 'Übernehmen', '', { key: options.key ?? '', kind: options.danger ? 'negative' : 'primary' })}</div>` : ''}`
    if (!this.sheet.open) this.sheet.showModal()
    this.syncOptions()
    if (options.autofocus) {
      const el = $(options.autofocus)
      focus(el)
      if (typeof el?.select === 'function') el.select()
    } else focus(findButton('cancel', this.sheet))
  }
  scriptMenu() {
    const d = this.cur
    this.dialog(
      d ? displayTitle(d) : 'Bibliothek',
      '<div class="rows">' +
        (d
          ? item('rename', 'Titel bearbeiten', '', 'pen-line') +
            item('star', d.star ? 'Aus Favoriten entfernen' : 'Als Favorit markieren', '', 'star') +
            item('duplicate', 'Duplizieren', '', 'copy') +
            item(
              'history',
              'Fassungen ansehen',
              'Gesicherte Stände öffnen oder wiederherstellen.',
              'history'
            ) +
            item('download', 'Textdatei sichern', 'UTF-8 mit allen Regiezeichen.', 'file-down') +
            item('markdown', 'Markdown sichern', 'Speichert den Skripttext als MD-Datei.', 'file-text') +
            item('delete', 'In den Papierkorb legen', '', 'trash-2', '', true)
          : item('create', 'Neues Skript', '', 'plus')) +
        '</div><h3>Bibliothek</h3><div class="rows">' +
        item('import', 'Datei öffnen', 'TXT, Markdown, DOCX oder Leselicht-Sicherung.', 'folder-open') +
        item('backup', 'Sicherung herunterladen', '', 'hard-drive') +
        (this.book.recoverable().length ? item('recover', 'Entwürfe prüfen', '', 'archive') : '') +
        item('help', 'Hilfe und Tastenkürzel', '', 'circle-help') +
        item('privacy', 'Datenschutz und Lizenzen', '', 'shield-check') +
        '</div>' +
        '<div class="more-links">' +
        button('check', 'Browser prüfen', 'monitor-check') +
        github() +
        '</div>'
    )
  }
  chapters() {
    const p = this.player,
      tl = this.tl
    this.dialog(
      'Abschnitte',
      `<div class="rows">${
        item(
          'take',
          'Stelle merken',
          timecode(p.time) + ' · Mit einem Klick hierhin zurückkehren.',
          'bookmark-plus'
        ) +
        (this.take
          ? item('return', 'Zur gemerkten Stelle', timecode(tl.restore(this.take)), 'bookmark-check') +
            item('forget-take', 'Merker entfernen', '', 'x')
          : '')
      }</div>
  <label class="find jump-search">${ic('search', 17)}<input type="search" id="jump-filter" maxlength="160" placeholder="Marken und Text suchen" aria-label="Marken und Text suchen" autocomplete="off"></label>
  <div class="jump-nav"><h3><span id="range-count" role="status"></span></h3>
  <div id="jump-pages">${b('page-before', 'Vorherige Abschnitte', 'chevron-left')}${b('page-after', 'Weitere Abschnitte', 'chevron-right')}</div></div>
  <div class="rows" id="jump-list"></div>
  ${!tl.markers.length ? '<p class="note">Mit # am Zeilenanfang setzt du im Editor benannte Marken.</p>' : ''}`
    )
    this.listJumps()
  }
  listJumps(page) {
    const tl = this.tl,
      count = 25
    const filter = $('jump-filter').value.trim().toLocaleLowerCase('de')
    const rows = tl.markers.length ? tl.markers : tl.speech
    const active = upper(rows, this.player.time + 1e-8, 'start') - 1
    const hits = []
    if (filter) {
      for (const entry of [tl.markers, tl.speech]) {
        for (const row of entry) {
          const name =
            row.type === 'marker'
              ? row.name
              : tl.source.body.slice(row.offset, row.endOffset).replaceAll('**', '')
          const at = name.toLocaleLowerCase('de').indexOf(filter)
          if (at < 0) continue
          const lo = Math.max(0, at - 26)
          hits.push({
            row,
            text:
              (lo ? '…' : '') +
              name.slice(lo, at + filter.length + 63) +
              (at + filter.length + 63 < name.length ? '…' : '')
          })
        }
      }
      hits.sort((a, b) => a.row.offset - b.row.offset)
    }
    const len = filter ? hits.length : rows.length
    const label = filter ? 'Treffer' : tl.markers.length ? 'Marken' : 'Absätze'
    this.jumpPage = Math.max(0, Math.min(page ?? Math.floor(active / count), Math.ceil(len / count) - 1))
    const start = this.jumpPage * count,
      end = Math.min(start + count, len)
    const jumps = []
    for (let i = start; i < end; i++) {
      const r = filter ? hits[i].row : rows[i]
      jumps.push(`<button type="button" class="jump" data-action="jump" data-key="${r.start}" aria-current="${rows[active] === r ? 'location' : 'false'}">
     <span>${String(i + 1).padStart(2, '0')}</span><strong>${str(filter ? hits[i].text : r.name)}</strong><time>${timecode(r.start)}</time></button>`)
    }
    write(
      $('range-count'),
      len
        ? label + ' · ' + (len > count ? start + 1 + '–' + end + ' von ' : '') + len
        : filter
          ? 'Keine Treffer'
          : 'Noch keine Absätze'
    )
    $('jump-pages').hidden = len <= count
    findButton('page-before', this.sheet).disabled = start === 0
    findButton('page-after', this.sheet).disabled = end === len
    $('jump-list').innerHTML = jumps.join('')
  }
  async history() {
    await this.book.flush()
    const key = this.active
    const versions = await this.book.versions(key)
    if (this.active !== key) return
    this.versions = versions
    const rows = versions.map((v, i) =>
      item(
        'version',
        'Fassung ' + (versions.length - i) + ' · ' + dateLabel(v.saved),
        displayTitle(v) + ' · ' + v.body.trim().slice(0, 80),
        'file-text',
        i
      )
    )
    this.dialog(
      'Fassungen',
      `<p>${str(displayTitle(this.cur))}</p>
  <div class="rows">${item('save-version', 'Aktuelle Fassung sichern', '', 'save')}</div>
  <p class="note">Leselicht behält bis zu zwölf Stände. Bei Änderungen sichert es den bisherigen Text in der Regel alle zwei Minuten. Identische Fassungen werden nicht doppelt abgelegt.</p>
  ${rows.length ? '<div class="rows">' + rows.join('') + '</div>' : '<p>Noch keine frühere Fassung.</p>'}`
    )
  }
  check() {
    let store = false
    try {
      const key = 'check.' + Date.now()
      store = sys.write(key, key) && sys.read(key) === key
      sys.remove(key)
    } catch {}
    const rows = [
      [
        'Lokaler Skriptspeicher',
        !this.book.sessionOnly && !this.failed,
        'IndexedDB ist geöffnet.',
        'Texte als Datei sichern.'
      ],
      [
        'Einstellungen und Leseposition',
        store,
        'Der Speichertest war erfolgreich.',
        'Einstellungen gelten nur in diesem Tab.'
      ],
      [
        'Schwebendes Fenster',
        supportsFloat(),
        'Die Schnittstelle ist vorhanden.',
        'Nutze ein zweites Fenster oder den Fokusmodus.'
      ],
      ['Vollbild', canFull(), 'Über die Symbolleiste erreichbar.', 'Nutze „Nur Text“.'],
      [
        'Bildschirm wach halten',
        !!navigator.wakeLock?.request,
        'In den Optionen aktivierbar.',
        'Ruhezustand am Gerät prüfen.'
      ],
      [
        'Sprechpausen',
        supportsVoice(),
        'Der Zugriff wird erst beim Start angefragt.',
        'Normales Lesen ist weiterhin möglich.'
      ]
    ]
    this.dialog(
      'Browser prüfen',
      `<p>Speicher und verfügbare Schnittstellen in diesem Fenster. Kamera und Mikrofon werden für diese Prüfung nicht geöffnet.</p>
   <div class="rows">${rows.map(([t, ok, yes, no]) => `<div class="status-row"><span class="${ok ? 'good' : 'muted'}">${ic(ok ? 'circle-check' : 'info')}</span><span><strong>${str(t)}</strong><small>${ok ? 'Verfügbar. ' : 'Eingeschränkt. '}${str(ok ? yes : no)}</small></span></div>`).join('')}</div>
   <p class="note">Browserberechtigungen und tatsächliche Geräteverfügbarkeit können den Start einzelner Funktionen verhindern.</p>
   <div class="rows">${item('window', 'Lesefenster einrichten', '', 'app-window') + item('privacy', 'Datenschutz und Lizenzen', '', 'shield-check')}</div>`
    )
  }
  async create(data, edit = true) {
    await this.book.flush()
    const records = await this.book.add([data])
    $('find').value = ''
    this.views.stars = false
    this.close(false)
    this.choose(records[0].id, edit ? 'edit' : 'read', edit)
    if (edit && data.title) focus(this.input)
  }
  backup() {
    if (!this.book.records.length) return this.message('Die Bibliothek ist leer.')
    this.dialog(
      'Sicherung',
      `<p>Beim Öffnen der Sicherung ${this.book.records.length === 1 ? 'ist' : 'sind'} ${formatCount(this.book.records.length, 'Skript', 'Skripte')} in der Bibliothek. Der Download liest die gespeicherten Texte erneut und enthält Favoriten, Papierkorb und die Leseeinstellungen dieses Fensters.</p>
    <p>Frühere Fassungen, die Leseposition und Mikrofonfreigaben bleiben auf diesem Gerät. Die Datei enthält Klartext.</p>
    <div class="rows">${item('download-all', 'Sicherung herunterladen', 'Alle aktuellen Texte in einer JSON-Datei.', 'download') + item('import', 'Sicherung öffnen', 'Kopien anlegen und vorhandene Skripte behalten.', 'upload')}</div>
    ${this.book.recoverable().length ? item('recover', 'Entwürfe prüfen', '', 'archive') : ''}`
    )
  }
  async incoming(files) {
    if (!files?.length || this.locked) return
    if (this.player.moving) this.player.pause()
    this.locked = true
    try {
      const result = await readFiles(files)
      this.imported = result
      const docs = result.items
      const summary = docs
        .slice(0, 8)
        .map(
          (d) =>
            '<li>' +
            str(displayTitle(d)) +
            ' <small>' +
            shortLabel(parse(d.body).words.length) +
            '</small></li>'
        )
        .join('')
      const settings = result.prefs && typeof result.prefs === 'object'
      this.dialog(
        'Dateien öffnen',
        `<p>${formatCount(docs.length, 'Skript', 'Skripte')} als neue Kopien übernehmen? Deine bisherigen Texte bleiben erhalten.</p><ul class="import-list">${summary}</ul>
    ${docs.length > 8 ? '<p>Weitere Skripte · ' + (docs.length - 8) + '</p>' : ''}${docs.some((d) => d.trash) ? '<p>Texte aus dem Papierkorb landen auch hier im Papierkorb.</p>' : ''}
    ${Array.from(files).some((f) => /\.docx$/i.test(f.name)) ? '<p class="note">Bei Word-Dokumenten liest Leselicht den Haupttext. Bilder und Formatierungen bleiben in der Originaldatei.</p>' : ''}
    ${settings ? '<label class="toggle">Leseeinstellungen übernehmen<input type="checkbox" class="switch" id="import-settings"></label>' : ''}`,
        { ok: 'import-now', label: 'Übernehmen', name: 'import' }
      )
    } catch (e) {
      this.dialog(
        'Öffnen nicht möglich',
        '<p>' + str(kindError(e)) + '</p>' + button('import', 'Andere Datei wählen', 'folder-open')
      )
    } finally {
      this.locked = false
    }
  }
  async importNow() {
    const { items, prefs } = this.imported
    const withSettings = $('import-settings')?.checked
    await this.book.flush()
    const created = await this.book.add(items)
    const first = created.find((x) => !x.trash)
    this.imported = null
    this.close(false)
    if (withSettings) this.applyOptions(prefs)
    if (first) {
      $('find').value = ''
      this.views.stars = false
      this.choose(first.id)
    } else this.list()
    tell(formatCount(created.length, 'Skript', 'Skripte') + ' übernommen')
  }
  recovered() {
    this.orphans = this.book.recoverable()
    const rows = this.orphans.map((entry, i) =>
      item('show-draft', displayTitle(entry.doc) + ' · ' + (i + 1), dateLabel(entry.saved), 'file-text', i)
    )
    this.dialog(
      'Entwürfe prüfen',
      `<p>${rows.length ? 'Ein anderer Tab hat diese Änderungen noch nicht bestätigt. Prüfe, ob er noch offen ist. Du kannst einen Entwurf als Kopie übernehmen.' : 'Es sind keine unbestätigten Entwürfe mehr vorhanden.'}</p><div class="rows">${rows.join('')}</div>`
    )
    this.alerts()
  }
  trash() {
    const docs = this.book.records.filter((d) => d.trash)
    const list = docs.map((d) =>
      item(
        'removed',
        displayTitle(d),
        dateLabel(d.updated) + ' · ' + d.body.slice(0, 52),
        'file-text',
        d.id
      )
    )
    this.dialog(
      'Papierkorb',
      list.length
        ? '<p>Du kannst jeden Text einzeln ansehen, zurückholen oder endgültig löschen.</p><div class="rows">' +
            list.join('') +
            '</div>'
        : '<p>Der Papierkorb ist leer.</p>'
    )
  }
  preview(d) {
    return (
      '<h3>' +
      str(displayTitle(d)) +
      '</h3><div class="preview" tabindex="0" role="region" aria-label="Textvorschau">' +
      str(d.body || 'Leeres Skript') +
      '</div>'
    )
  }
  windowPanel() {
    const active = this.popup.open
    this.dialog(
      'Lesefenster',
      active
        ? `<p>${this.popup.kind === 'float' ? 'Dein schwebendes Fenster ist aktiv.' : 'Das separate Fenster ist geöffnet.'} Die Schriftgröße und die Lesestelle bleiben in beiden Ansichten gekoppelt.</p>
    <div class="rows">${item('raise', 'Fenster anzeigen', '', 'app-window') + item('detach', 'Fenster schließen', 'Der Leselauf pausiert.', 'x')}</div>`
        : aboutReader(),
      { live: true }
    )
  }
  async dispatch(action, el = null, reader = this.reader) {
    if (this.busy || this.locked) return
    const serial = [
      'create',
      'duplicate',
      'pick',
      'history',
      'save-version',
      'save',
      'permanent',
      'undelete',
      'trash-now',
      'load-version',
      'import-now',
      'copy-version',
      'open-draft',
      'delete-draft',
      'retry',
      'refresh',
      'download-all',
      'download',
      'markdown'
    ]
    const busy = serial.includes(action)
    if (busy) this.busy = true
    try {
      if (this.sheet.open && reader === this.popup.reader && !this.sheet.contains(el)) {
        if (action === 'detach') this.popup.clear()
        else if (action === 'disarm') this.player.mic(false)
        else if (['play', 'surface'].includes(action) && this.player.moving) this.player.pause()
        else window.focus()
        return
      }
      await this.action(action, el?.dataset.key ?? '', reader)
    } catch (e) {
      this.message(kindError(e))
    } finally {
      if (busy) this.busy = false
    }
  }
  async action(name, k, reader) {
    const p = this.player,
      d = this.cur,
      cmd = (key, n) => this.changeSetting(key, n),
      pref = this.prefs
    const empty = !this.tl.source.words.length
    switch (name) {
      case 'surface':
      case 'play':
        if (!empty) await p.toggle()
        return
      case 'slower':
      case 'faster':
        return cmd('wpm', pref.wpm + (name === 'slower' ? -5 : 5))
      case 'small':
      case 'big':
        return cmd('size', pref.size + (name === 'small' ? -2 : 2))
      case 'home':
        p.seek(0)
        return
      case 'end':
        p.seek(this.tl.total)
        return
      case 'ahead':
      case 'back':
        p.seek(p.time + (name === 'back' ? -5 : 5))
        return
      case 'up':
      case 'down':
        reader.step(name === 'up' ? -1 : 1)
        return
      case 'previous':
      case 'next':
        p.seek(offsetForChapter(this.tl, p.time, name === 'previous' ? -1 : 1))
        return
      case 'mirror':
        return cmd('mirrorX', !pref.mirrorX)
      case 'preset':
        return cmd('wpm', Number(k))
      case 'palette':
        return cmd('contrast', k)
      case 'total':
        reader.remaining = !reader.remaining
        reader.paint(true)
        return
      case 'pace':
        if (reader.compact) return reader.popTempo()
        this.dialog(
          'Lesetempo',
          `<fieldset>${range('Wörter pro Minute', 'wpm', pref.wpm, 40, 320, 1, '').replaceAll('setting-wpm', 'quick-wpm')}
    <div class="presets tempo">${[100, 130, 160, 190].map((v) => button('preset', v + ' Wörter pro Minute', '', { caption: String(v), key: v })).join('')}</div>
    ${button('measure', 'Tempo messen', 'timer', { kind: 'row-pick' })}</fieldset>${empty ? '' : field('Gewünschte Sendezeit', 'goal', '<div class="goal"><input id="goal" type="text" inputmode="text" autocomplete="off" placeholder="Min:Sek" maxlength="8" aria-describedby="estimate">' + button('set-goal', 'Tempo berechnen', 'timer', { kind: 'primary' }) + '</div><p class="note" role="status" id="estimate">Gib Minuten und Sekunden ein, etwa 2:30.</p>')}<p>Geschätzte Dauer · <strong data-target>${timecode(this.tl.total, true)}</strong></p><p class="note">Die Gesamtdauer enthält feste Pausen. An den Stopps entscheidest du selbst, wann es weitergeht.</p>
    ${button('cancel', 'Fertig', 'check', { kind: 'primary wide' })}`,
          { live: true }
        )
        return
      case 'measure':
        this.refreshText()
        this.rehearsal = new Rehearsal(this.tl.source)
        this.dialog('Tempo messen', this.rehearsal.panel(), { autofocus: 'trial-toggle' })
        $('trial-toggle').scrollIntoView({ block: 'nearest' })
        return
      case 'trial-toggle':
        return this.rehearsal?.toggle()
      case 'trial-use': {
        const rate = this.rehearsal?.rate
        if (!rate) return
        cmd('wpm', rate)
        this.close()
        tell('Tempo übernommen · ' + rate + ' Wörter pro Minute')
        return
      }
      case 'set-goal': {
        const goal = $('goal'),
          info = $('estimate')
        try {
          const rate = targetRate(this.tl.source, goal.value)
          cmd('wpm', rate)
          write(info, 'Für diesen Text sind es rund ' + rate + ' Wörter pro Minute.')
          goal.removeAttribute('aria-invalid')
        } catch (error) {
          write(info, error.message)
          goal.setAttribute('aria-invalid', 'true')
          focus(goal)
        }
        return
      }
      case 'close-tempo':
        reader.popTempo(false)
        return
      case 'adjust-pace':
        return cmd('wpm', Number(q('#p-rate', reader.host).value))
      case 'chapters':
        return this.chapters()
      case 'page-before':
      case 'page-after': {
        this.listJumps(this.jumpPage + (name === 'page-before' ? -1 : 1))
        q('#jump-list .jump')?.focus()
        return
      }
      case 'take':
        this.take = this.tl.anchor(p.time)
        sys.write('take.' + this.active, this.take)
        this.close()
        tell('Stelle gemerkt · ' + timecode(p.time))
        return
      case 'return':
        this.close()
        p.seek(this.tl.restore(this.take))
        return
      case 'forget-take':
        this.take = null
        sys.remove('take.' + this.active)
        this.close()
        tell('Merker entfernt')
        return
      case 'jump':
        this.close()
        p.seek(Number(k))
        return
      case 'voice':
        this.dialog('Sprechpausen', voicePane(p))
        return
      case 'toggle-mic':
      case 'disarm':
        this.close()
        p.mic(name === 'toggle-mic' && !p.arm)
        this.syncOptions()
        if (p.arm && narrow.matches) this.setView('read')
        tell(p.arm ? 'Mikrofon wird beim Start angefragt.' : 'Mikrofonsteuerung aus')
        return
      case 'shelf': {
        const collapsed = !q('.library').getClientRects().length
        if (collapsed && this.views.panel && window.matchMedia('(max-width:1099px)').matches)
          this.views.panel = false
        this.views.shelf = collapsed
        sys.write('shelf', collapsed)
        this.syncView()
        focus(this.views.shelf ? findButton('shelf', q('.library')) : findButton('shelf', $('main')))
        return
      }
      case 'focus':
        this.close(false)
        if (!d) return this.message('Wähle zuerst ein Skript.')
        this.plain(!this.views.focus)
        focus(this.reader.nodes.surface)
        return
      case 'full':
        if (!d) return this.message('Wähle zuerst ein Skript.')
        await this.full()
        return
      case 'library':
        this.setView('library')
        return
      case 'read':
      case 'edit':
        if (!d) {
          if (name === 'edit') return this.create({ body: '' })
          this.setView('read')
          return
        }
        this.setView(name, true)
        return
      case 'here':
        this.refreshText()
        this.setView('read', true)
        p.seek(this.tl.atOffset(this.input.selectionStart))
        return
      case 'options':
        if (narrow.matches) {
          this.setView('options')
          return
        }
        this.views.panel = !this.views.panel
        this.syncView()
        if (this.views.panel) focus(findButton('close-options'))
        return
      case 'close-options':
        this.views.panel = false
        this.setView(this.views.view, true)
        return
      case 'reset-settings':
        this.dialog(
          'Optionen zurücksetzen?',
          '<p>Lesetempo, Schrift, Spiegelung und alle weiteren Leseeinstellungen werden auf die Ausgangswerte zurückgesetzt. Deine Skripte bleiben erhalten.</p>',
          { ok: 'reset-now', label: 'Zurücksetzen' }
        )
        return
      case 'reset-now':
        this.close()
        p.mic(false)
        this.applyOptions(defaults)
        tell('Leseoptionen zurückgesetzt')
        return
      case 'window':
        return this.windowPanel()
      case 'open-window':
      case 'float':
        if (!d) return this.message('Wähle zuerst ein Skript.')
        if (empty) return this.message('Gib zuerst Sprechtext ein.')
        this.close(false)
        this.setView('read')
        await this.popup.show(name === 'float' ? 'float' : 'pop')
        return
      case 'detach':
        this.close()
        this.popup.clear()
        return
      case 'raise':
        this.close()
        this.popup.window?.focus()
        return
      case 'cancel':
        this.close()
        return
      case 'script':
        this.scriptMenu()
        return
      case 'syntax':
        this.dialog('Regiezeichen', instructions())
        return
      case 'help':
        this.dialog('Leselicht verwenden', help())
        return
      case 'privacy':
        this.dialog('Datenschutz und Lizenzen', privatePane())
        return
      case 'check':
        return this.check()
      case 'later':
        this.orphans = []
        this.alerts()
        return
      case 'acknowledge':
        this.conflicted = false
        this.alerts()
        return
      case 'retry':
        await this.book.flush()
        await this.book.changed()
        this.failed = false
        this.alerts()
        this.refreshStatus()
        this.syncSoon()
        return
      case 'refresh':
        if (p.moving) p.pause()
        await this.sync(true)
        return
      case 'favourites':
        this.views.stars = !this.views.stars
        this.list()
        return
      case 'pick': {
        const target = this.book.get(k)
        if (!target || target.trash) return
        if (p.moving) p.pause()
        await this.book.flush()
        await this.sync()
        if (!this.book.get(k) || this.book.get(k).trash)
          return this.message('Das Skript wurde in einem anderen Fenster entfernt.')
        if (k === this.active) this.setView('read', true)
        else {
          this.choose(k)
          focus(this.reader.nodes.surface)
        }
        return
      }
      case 'create':
        await this.create({ body: '' })
        return
      case 'duplicate':
        await this.create({ body: d.body, title: concatTitles(displayTitle(d), 'Kopie') })
        return
      case 'star':
        this.book.edit(d.id, { star: !d.star })
        this.close()
        this.list()
        return
      case 'rename':
        this.close(false)
        this.setView('edit')
        focus(this.title)
        this.title.select()
        return
      case 'undo':
      case 'redo':
        return this.undoText(name === 'redo')
      case 'bold':
        this.insert('bold')
        return
      case 'stop':
        this.insert('stop')
        return
      case 'note':
      case 'break':
      case 'mark': {
        this.selection = { lo: this.input.selectionStart, hi: this.input.selectionEnd }
        const wait = name === 'break',
          label = wait ? 'Dauer in Sekunden' : name === 'mark' ? 'Name der Marke' : 'Hinweis für dich'
        const title = wait ? 'Pause einfügen' : name === 'mark' ? 'Marke einfügen' : 'Regiehinweis einfügen'
        const html = wait
          ? field(
              label,
              'length',
              '<input type="number" id="length" min="0.1" max="99" step="0.1" value="2">',
              'Zwischen 0,1 und 99 Sekunden.'
            )
          : field(
              label,
              'command',
              `<input id="command" type="text" maxlength="100" placeholder="${name === 'note' ? 'Blick heben' : 'Einleitung'}" spellcheck="false">`
            )
        this.dialog(title, html, {
          ok: 'insert',
          key: name,
          label: 'Einfügen',
          autofocus: wait ? 'length' : 'command'
        })
        return
      }
      case 'insert': {
        if (k === 'break') {
          const node = $('length')
          if (!(node.checkValidity() && node.valueAsNumber >= 0.1 && node.valueAsNumber <= 99)) {
            focus(node)
            return this.message('Gib eine Dauer zwischen 0,1 und 99 Sekunden ein.')
          }
          node.value = Number(node.value).toFixed(1).replace(/\.0$/, '')
        } else if (!cleanTitle($('command').value)) {
          focus($('command'))
          return this.message('Gib zuerst einen Text ein.')
        }
        this.insert(k)
        return
      }
      case 'trash':
        this.trash()
        return
      case 'delete':
        this.dialog(
          'Skript in den Papierkorb legen?',
          `<p>„${str(displayTitle(d))}“ und seine Fassungen können später wiederhergestellt werden.</p>`,
          { ok: 'trash-now', key: d.id, danger: true, label: 'In den Papierkorb' }
        )
        return
      case 'trash-now': {
        await this.book.flush()
        if (this.active !== k) throw Error('Das Skript hat sich geändert. Prüfe beide Fassungen.')
        this.book.edit(k, { trash: true })
        await this.book.flush()
        this.close(false)
        this.choose(this.book.records.find((o) => !o.trash)?.id)
        return
      }
      case 'removed': {
        const removed = this.book.get(k)
        if (!removed?.trash) throw Error('Skript nicht mehr im Papierkorb.')
        this.dialog(
          'Gelöschtes Skript',
          this.preview(removed) +
            '<div class="rows">' +
            item('undelete', 'Wiederherstellen', '', 'undo-2', k) +
            item('purge', 'Endgültig löschen', '', 'trash-2', k, true) +
            '</div>'
        )
        return
      }
      case 'undelete': {
        const removed = this.book.get(k)
        if (!removed?.trash) throw Error('Skript nicht mehr im Papierkorb.')
        this.book.edit(k, { trash: false })
        await this.book.flush()
        this.close(false)
        this.views.stars = false
        $('find').value = ''
        this.choose(k)
        return
      }
      case 'purge':
        this.dialog(
          'Endgültig löschen?',
          `<p>„${str(displayTitle(this.book.get(k)))}“ und alle zugehörigen Fassungen werden aus dieser Bibliothek entfernt. Das lässt sich nicht rückgängig machen.</p>`,
          { ok: 'permanent', key: k, label: 'Endgültig löschen', danger: true }
        )
        return
      case 'permanent':
        await this.book.discard(this.book.get(k))
        this.times.delete(k)
        this.list()
        this.trash()
        return
      case 'history':
        return this.history()
      case 'save':
      case 'save-version':
        if (!d) return
        await this.book.flush(true)
        await this.book.manual(this.cur)
        if (name === 'save-version') await this.history()
        else tell(this.book.sessionOnly ? 'Fassung nur in diesem Tab gesichert' : 'Fassung gesichert')
        return
      case 'version': {
        const v = this.versions[Number(k)]
        this.dialog(
          'Fassung ' + (this.versions.length - Number(k)),
          this.preview(v) +
            '<div class="rows">' +
            item('copy-version', 'Als Kopie öffnen', 'Die jetzige Fassung bleibt unverändert.', 'copy', k) +
            item('restore', 'Diese Fassung übernehmen', 'Ersetzt den aktuellen Text.', 'history', k) +
            '</div>'
        )
        return
      }
      case 'copy-version': {
        const v = this.versions[Number(k)]
        return this.create({ body: v.body, title: concatTitles(displayTitle(v), 'Kopie') })
      }
      case 'restore':
        this.dialog(
          'Fassung übernehmen?',
          `<p>Stand vom ${dateLabel(this.versions[Number(k)].saved)} für „${str(displayTitle(d))}“ übernehmen? Den aktuellen Text findest du danach unter „Fassungen“.</p>`,
          { ok: 'load-version', key: k, label: 'Übernehmen' }
        )
        return
      case 'load-version': {
        const v = this.versions[Number(k)]
        if (v.id !== this.active) throw Error('Bitte öffne die Fassungen dieses Skripts neu.')
        await this.book.manual(d)
        this.book.edit(d.id, { body: v.body, title: v.title })
        await this.book.flush(true)
        this.close(false)
        this.choose(this.active, 'edit')
        tell('Fassung übernommen')
        return
      }
      case 'download':
      case 'markdown': {
        const ext = name === 'markdown' ? 'md' : 'txt'
        const fresh = await this.book.latest(d.id)
        if (!this.sheet.open && (!this.cur || d.id !== this.active)) return
        const here = this.cur || d
        if (
          here.id === d.id &&
          !this.failed &&
          (!fresh || fresh.body !== here.body || fresh.title !== here.title || fresh.trash)
        ) {
          this.exportChoice = { local: here, fresh, ext }
          this.dialog(
            'Welche Fassung sichern?',
            `<p>Das Skript wurde in einem anderen Fenster ${fresh && !fresh.trash ? 'geändert' : 'gelöscht'}. Wähle die Fassung für die Datei.</p><div class="rows">${item('export-local', 'Angezeigten Text sichern', displayTitle(here) + ' · ' + here.body.slice(0, 68), 'file-down')}${fresh && !fresh.trash ? item('export-fresh', 'Neueren Text sichern', displayTitle(fresh) + ' · ' + fresh.body.slice(0, 68), 'file-text') : ''}</div>`
          )
          return
        }
        textDownload(here, ext)
        this.close()
        return
      }
      case 'export-local':
      case 'export-fresh': {
        const x = this.exportChoice
        textDownload(name === 'export-local' ? x.local : x.fresh, x.ext)
        this.exportChoice = null
        this.close()
        return
      }
      case 'backup':
        this.backup()
        return
      case 'download-all': {
        const records = await this.book.latest()
        if (!records.length) return this.message('Die Bibliothek ist leer.')
        const data = backup(records, this.prefs)
        if (new Blob([data]).size > 24 * 1024 * 1024)
          return this.message(
            'Diese Bibliothek ist für einen einzelnen Import zu groß. Sichere die Skripte einzeln.'
          )
        download('Leselicht-' + dateStamp() + '.json', data, 'application/json')
        this.close()
        return
      }
      case 'import':
        this.close()
        $('input-file').click()
        return
      case 'import-now':
        await this.importNow()
        return
      case 'recover':
        this.recovered()
        return
      case 'show-draft': {
        const e = this.orphans[Number(k)]
        this.dialog(
          'Ungesicherter Entwurf',
          this.preview(e.doc) +
            '<div class="rows">' +
            item('open-draft', 'Kopie übernehmen', 'Ein neues Skript anlegen.', 'copy', k) +
            item(
              'drop-draft',
              'Entwurf verwerfen',
              'Nur den unbestätigten Entwurf entfernen.',
              'trash-2',
              k,
              true
            ) +
            '</div>'
        )
        return
      }
      case 'open-draft': {
        const e = this.orphans[Number(k)]
        await this.create({ title: concatTitles(displayTitle(e.doc), 'Entwurf'), body: e.doc.body })
        this.book.forgetDraft(e)
        this.orphans = this.book.recoverable()
        this.alerts()
        return
      }
      case 'drop-draft':
        this.dialog(
          'Entwurf verwerfen?',
          '<p>Der unbestätigte Text kann danach nicht mehr aus der Entwurfssicherung geöffnet werden.</p>',
          { ok: 'delete-draft', key: k, danger: true, label: 'Verwerfen' }
        )
        return
      case 'delete-draft':
        this.book.forgetDraft(this.orphans[Number(k)])
        this.recovered()
        return
      default:
        throw Error('Diese Aktion ist gerade nicht verfügbar.')
    }
  }
  key(e, pop = false) {
    if (e.isComposing || e.defaultPrevented || this.composing) return
    const key = e.key,
      small = key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey
    const run = (action) => {
      e.preventDefault()
      if (!e.repeat || ['back', 'ahead', 'up', 'down', 'slower', 'faster'].includes(action))
        this.dispatch(action, null, pop ? this.popup.reader : this.reader)
    }
    if (this.sheet.open) {
      if (mod && small === 's') {
        e.preventDefault()
        return
      }
      if (key === 'Enter' && e.target.id === 'jump-filter') {
        e.preventDefault()
        q('#jump-list .jump')?.click()
        return
      }
      if (key === 'Enter' && e.target.id === 'goal') {
        e.preventDefault()
        findButton('set-goal', this.sheet)?.click()
        return
      }
      if (key === 'Enter' && e.target.matches('#length,#command')) {
        e.preventDefault()
        q('.sheet-bottom .primary', this.sheet)?.click()
      }
      if (key === 'Escape' && pop) {
        e.preventDefault()
        this.close()
      }
      return
    }
    if (key === 'Escape') {
      if (pop) return run(this.popup.reader?.hasTempo ? 'close-tempo' : 'detach')
      if (this.views.focus) {
        e.preventDefault()
        this.plain(false)
        focus(this.reader.nodes.surface)
      } else if (this.player.moving) {
        e.preventDefault()
        this.player.pause()
      } else if (
        (!narrow.matches && this.views.panel) ||
        (narrow.matches && this.views.screen === 'options')
      )
        return run('close-options')
      return
    }
    if (e.altKey) return
    if (mod) {
      if (small === 's' && !e.shiftKey && this.cur) return run('save')
      if (small === 'l' && e.shiftKey && !pop) return run('create')
      if (small === 'b' && e.target === this.input) return run('bold')
      if (e.target === this.input && (small === 'z' || (small === 'y' && e.ctrlKey)))
        return run(e.shiftKey || small === 'y' ? 'redo' : 'undo')
      if (key === 'Enter' && this.views.view === 'edit') return run('here')
      return
    }
    if (editing(e.target) || e.target.matches('input,select,[contenteditable=true]')) return
    if (
      !pop &&
      (!this.cur || this.views.view !== 'read' || (narrow.matches && this.views.screen !== 'read'))
    )
      return
    const k = key === ' ' ? 'Space' : key
    if (k === 'Space' && e.target.closest('button,a') && !e.target.closest('.surface,.run')) return
    const action = new Map([
      ['Space', 'play'],
      ['ArrowDown', 'down'],
      ['ArrowUp', 'up'],
      ['ArrowRight', 'ahead'],
      ['ArrowLeft', 'back'],
      ['PageDown', 'next'],
      ['PageUp', 'previous'],
      ['Home', 'home'],
      ['End', 'end'],
      ['+', 'faster'],
      ['=', 'faster'],
      ['-', 'slower'],
      ['m', 'mirror'],
      ...(pop
        ? []
        : [
            ['f', 'focus'],
            ['v', 'full']
          ])
    ]).get(k.length === 1 ? k.toLowerCase() : k)
    if (action) run(action)
  }
  bind() {
    document.addEventListener('keydown', (e) => this.key(e))
    document.addEventListener('click', (e) => {
      const el = e.target.closest('button[data-action]')
      if (el && !el.disabled) this.dispatch(el.dataset.action, el)
    })
    document.addEventListener('input', (e) => {
      const n = e.target
      if (n === this.input || n === this.title) {
        this.edit()
        return
      }
      if (n === $('find')) {
        this.list()
        return
      }
      if (n.id === 'jump-filter') {
        this.listJumps(0)
        return
      }
      if (n.id === 'goal') {
        n.removeAttribute('aria-invalid')
        write($('estimate'), 'Minuten:Sekunden · Feste Pausen sind eingerechnet.')
        return
      }
      if (n.dataset?.setting) {
        const val =
          n.type === 'checkbox'
            ? n.checked
            : n.type === 'range' || n.dataset.setting === 'countdown'
              ? Number(n.value)
              : n.value
        this.changeSetting(n.dataset.setting, val)
      }
    })
    this.title.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        focus(this.input)
      }
    })
    this.title.addEventListener('blur', () => {
      if (this.cur && this.title.value !== cleanTitle(this.title.value)) {
        this.title.value = cleanTitle(this.title.value)
        this.edit()
      }
    })
    this.input.addEventListener('beforeinput', (e) => {
      if (this.locked) {
        e.preventDefault()
        return
      }
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
        if (e.cancelable) {
          e.preventDefault()
          this.undoText(e.inputType === 'historyRedo')
        }
        return
      }
      this.beforeInput = { prior: this.selected(), type: e.inputType }
      if (!e.isComposing && (e.inputType === 'insertText' || e.inputType === 'insertFromPaste') && e.data)
        this.paste(e, e.data)
    })
    this.input.addEventListener('paste', (e) => {
      this.paste(e, e.clipboardData?.getData('text/plain'))
    })
    this.input.addEventListener('compositionstart', () => {
      this.composing = true
    })
    this.input.addEventListener('compositionend', () => {
      this.composing = false
      this.edit()
    })
    this.sheet.addEventListener('cancel', (e) => {
      e.preventDefault()
      this.close()
    })
    this.sheet.addEventListener('click', (e) => {
      if (e.target !== this.sheet) return
      const box = this.sheet.getBoundingClientRect()
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
        this.close()
    })
    const fs = () => {
      if (!fullElement()) this.plain(false)
      this.syncView()
    }
    document.addEventListener('fullscreenchange', fs)
    document.addEventListener('webkitfullscreenchange', fs)
    narrow.addEventListener('change', () => {
      this.views.screen = this.views.view
      this.syncView()
    })
    $('input-file').addEventListener('change', (e) => {
      const f = Array.from(e.target.files)
      e.target.value = ''
      this.incoming(f)
    })
    const dragging = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
    window.addEventListener('dragover', (e) => {
      if (!dragging(e)) return
      e.preventDefault()
      if (this.sheet.open) return
      e.dataTransfer.dropEffect = 'copy'
      $('drop').hidden = false
      clearTimeout(this.dragTimer)
      this.dragTimer = setTimeout(() => {
        $('drop').hidden = true
      }, 800)
    })
    window.addEventListener('drop', (e) => {
      if (!dragging(e)) return
      e.preventDefault()
      $('drop').hidden = true
      if (!this.sheet.open) this.incoming(e.dataTransfer.files)
    })
    window.addEventListener('dragleave', (e) => {
      if (!e.relatedTarget) $('drop').hidden = true
    })
    document.addEventListener('visibilitychange', () => {
      this.player.visibility()
      if (document.hidden) {
        this.persist()
        this.book.flush().catch(() => {})
      } else this.sync()
    })
    window.addEventListener('focus', () => this.sync())
    window.addEventListener('storage', (e) => {
      if (e.key?.startsWith('leselicht.1.')) this.sync()
    })
    setInterval(() => this.sync(), 1800)
    window.addEventListener('beforeunload', (e) => {
      if (
        this.failed ||
        (this.book.sessionOnly && this.sessionEdits) ||
        (this.book.pend.size && this.book.stashOk === false)
      ) {
        e.preventDefault()
        e.returnValue = true
      }
    })
    window.addEventListener('pagehide', () => {
      if (this.rehearsal) this.close(false)
      this.persist(true)
      this.player.halt()
      this.popup.clear(false)
      this.book.flush().catch(() => {})
    })
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        this.popupChange(false)
        this.sync()
        this.syncView()
      }
    })
  }
}

const app = new App()
app.init().catch(() => {
  $('app').innerHTML =
    `<main class="boot"><h1>Leselicht</h1><p>Die Bibliothek konnte nicht geöffnet werden. Prüfe deinen Browserspeicher und versuche es erneut. Lösche die vorhandenen Websitedaten nicht.</p><button class="btn primary" type="button" id="restart">Erneut versuchen</button></main>`
  $('restart').onclick = () => location.reload()
})
