import { Reader } from './reader.js'
import { query, write } from './ui.js'

export const supportsFloat = () =>
  typeof window.documentPictureInPicture?.requestWindow === 'function' &&
  window.isSecureContext &&
  window.top === window

export class Companion {
  constructor(player, callbacks) {
    this.p = player
    this.cb = callbacks
    this.window = null
    this.reader = null
    this.busy = false
    this.kind = ''
  }
  get open() {
    return this.window && !this.window.closed && this.reader
  }
  get visible() {
    if (!this.open) return false
    try {
      return this.window.document.visibilityState !== 'hidden'
    } catch {
      return false
    }
  }
  async show(kind) {
    if (this.busy) return false
    if (this.open) {
      this.window.focus()
      return true
    }
    this.busy = true
    let w
    try {
      if (kind === 'float') {
        if (!supportsFloat()) throw Error('Das schwebende Fenster ist hier nicht verfügbar.')
        w = await window.documentPictureInPicture.requestWindow({ width: 720, height: 328 })
      } else {
        w = window.open('', '_blank', 'popup=yes,width=870,height=510,resizable=yes,scrollbars=no')
      }
      if (!w || w.closed) throw Error('Fenster blockiert')
      const doc = w.document
      doc.documentElement.lang = 'de'
      doc.title = 'Leselicht · Lesefenster'
      const css = doc.createElement('style')
      css.textContent = query('style').textContent
      const meta = doc.createElement('meta')
      meta.name = 'viewport'
      meta.content = 'width=device-width, initial-scale=1'
      doc.head.append(meta, css)
      doc.body.className = 'viewer'
      const main = doc.createElement('main')
      main.id = 'companion'
      doc.body.replaceChildren(main)
      this.window = w
      this.kind = kind
      this.reader = new Reader(main, this.p, this.cb.actions, true)
      const keep = this.reader
      const off = () => {
        if (this.reader !== keep) return
        this.clear(true)
      }
      w.addEventListener('pagehide', off, { once: true })
      w.addEventListener('keydown', (e) => this.cb.key(e, true))
      doc.addEventListener('visibilitychange', () => this.p.visibility())
      this.timer = setInterval(() => {
        if (w.closed) off()
      }, 500)
      this.cb.change(true)
      this.p.visibility()
      return true
    } catch {
      try {
        w?.close()
      } catch {}
      this.clear(false)
      this.cb.error(
        kind === 'float'
          ? 'Dein Browser hat das schwebende Fenster abgelehnt. Wähle „Zweites Fenster“.'
          : 'Der Browser hat das Lesefenster blockiert. Erlaube Pop-ups für diese Seite und versuche es erneut.'
      )
      return false
    } finally {
      this.busy = false
    }
  }
  title(name) {
    if (this.open) write(this.reader.nodes['stage-name'], name)
  }
  clear(notify = true) {
    if (this.clearing || (!this.window && !this.reader)) return
    this.clearing = true
    const w = this.window
    clearInterval(this.timer)
    try {
      this.reader?.destroy()
    } catch {}
    this.reader = null
    this.window = null
    this.kind = ''
    try {
      if (w && !w.closed) w.close()
    } catch {}
    if (notify) {
      if (this.p.moving) this.p.pause()
      this.cb.change(false)
    }
    this.clearing = false
  }
}
