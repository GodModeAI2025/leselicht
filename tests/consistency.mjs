import { seen, saved, reading, deck, btn, sleepUI } from './driver.mjs'
const edit = (env, p) => env.act(p, 'edit', '.chooser')
async function load(p, title) {
  const els = p.locator('.pick').filter({ hasText: title })
  await els.first().click()
  await seen(p, '#current-title', title)
}
async function exportAll(env, p, stem, opened = false) {
  if (!opened) await env.act(p, 'backup', '.library')
  const data = await env.download(p, () => env.dialog(p, 'download-all'), 'json', stem)
  return JSON.parse(data.toString('utf8')).scripts
}
export async function tabs(env) {
  const { p: a, open, act, dialog, ok, eq, log, capture } = env
  const b = await open()
  await edit(env, a)
  await edit(env, b)
  const head = 'Doppelprobe 137'
  const one = 'Fassung A\nDie erste Szene.'
  await a.fill('#title', head)
  await a.fill('#body', one)
  await saved(a)
  try {
    await seen(b, '#title', head, 3800)
  } catch (e) {
    if (env.engine !== 'firefox' || !env.where.startsWith('file')) throw e
    await b.reload()
    await b.waitForSelector('.workspace')
    if (!(await b.locator('.pick').filter({ hasText: head }).count())) {
      log.boundary = 'Getrennte Dateispeicher'
      eq(await b.locator('.pick').count(), 3, 'Getrennte Dateiprofile ohne gemeinsames Exemplar')
      return
    }
    throw e
  }
  eq(await b.inputValue('#body'), one, 'A → B ohne Neuladen')
  const two = 'Fassung B\nDie zweite Szene.'
  await b.fill('#body', two)
  await saved(b)
  await seen(a, '#body', two)
  eq(await a.inputValue('#body'), two, 'B → A ohne Neuladen')
  await act(b, 'read', '.chooser')
  await act(b, 'options', '#stage')
  await b.selectOption('#setting-countdown', '0')
  await act(b, 'close-options')
  await act(b, 'play')
  await deck(b, 'play')
  await a.fill('#body', 'Zwischenstand im ersten Fenster')
  await saved(a)
  await seen(b, '#alert', 'Andere Fassung')
  ok((await reading(b)).text === 'Fassung B', 'Änderung lässt laufenden Lesetext stehen')
  await act(b, 'refresh')
  await seen(b, '.reader-line', 'Zwischenstand')
  ok((await reading(b)).state !== 'play', 'Bewusstes Aktualisieren pausiert den Text')
  await edit(env, b)
  const alpha = 'Lokal A · Text hat Vorrang'
  const beta = 'Lokal B · Eigenständiger Text'
  await Promise.all([a.fill('#body', alpha), b.fill('#body', beta)])
  await Promise.all([saved(a), saved(b)])
  await Promise.all([
    seen(a, '.documents', 'parallele Fassung'),
    seen(b, '.documents', 'parallele Fassung')
  ])
  const [savA, savB] = await Promise.all([exportAll(env, a, 'parallel-A'), exportAll(env, b, 'parallel-B')])
  for (const source of [savA, savB])
    eq(
      [source.filter((s) => s.body === alpha).length, source.filter((s) => s.body === beta).length],
      [1, 1],
      'Beide gleichzeitigen Entwürfe erhalten'
    )
  eq(
    [await a.inputValue('#body'), await b.inputValue('#body')],
    [alpha, beta],
    'Eigene Fassung bleibt aktiv'
  )
  const fork = (await b.locator(btn('acknowledge')).isVisible()) ? b : a
  await capture(fork, 'Parallel')
  await act(fork, 'acknowledge')
  await Promise.all([a.reload(), b.reload()])
  await Promise.all([a.waitForSelector('.workspace'), b.waitForSelector('.workspace')])
  eq(
    [await a.locator('.pick').count(), await b.locator('.pick').count()],
    [4, 4],
    'Nach Neustart vier Skripte vorhanden'
  )
  await load(a, 'Sprechprobe')
  await edit(env, a)
  await act(b, 'backup', '.library')
  await a.fill('#body', 'Späte Änderung aus Fenster A')
  await saved(a)
  await sleepUI(b, 410)
  const crossed = await exportAll(env, b, 'spaete-A', true)
  ok(
    crossed.some((s) => s.body === 'Späte Änderung aus Fenster A'),
    'Bereits geöffnete Sicherung in B enthält den letzten gespeicherten Stand aus A'
  )
  await load(b, 'Die erste Frage')
  await edit(env, b)
  await act(a, 'backup', '.library')
  await b.fill('#body', 'Späte Änderung aus Fenster B')
  await saved(b)
  await sleepUI(a, 320)
  const crossed2 = await exportAll(env, a, 'spaete-B', true)
  ok(
    crossed2.some((s) => s.body === 'Späte Änderung aus Fenster B'),
    'Bereits geöffnete Sicherung in A enthält den letzten gespeicherten Stand aus B'
  )
  await b.bringToFront()
  await load(b, 'Sprechprobe')
  await edit(env, b)
  eq(
    await b.inputValue('#body'),
    'Späte Änderung aus Fenster A',
    'Skriptauswahl im zweiten Fenster liest den aktuellen Text'
  )
  for (const [i, choice] of ['export-local', 'export-fresh'].entries()) {
    const displayed = await b.inputValue('#body')
    await act(b, 'script')
    const text = 'Weitere Fassung A ' + i
    await a.bringToFront()
    await a.fill('#body', text)
    await saved(a)
    eq(await a.inputValue('#body'), text, 'Eingabe im Vordergrund bestätigt · ' + choice)
    await b.bringToFront()
    await dialog(b, 'download')
    await seen(b, '#sheet-title', 'Welche Fassung')
    const data = await env.download(b, () => dialog(b, choice), 'txt', choice)
    eq(
      data.toString('utf8'),
      i ? text : displayed,
      'Export unterscheidet angezeigten und neueren Text · ' + choice
    )
    await b.bringToFront()
    await seen(b, '#body', text, 5500)
  }
}
export async function noStorage({ p, act, dialog, eq, ok, download, capture }) {
  await seen(p, '#alert', 'Kein dauerhafter')
  await act(p, 'create', '.library')
  await p.locator('#body').fill('Krone vor dem Schließen sichern')
  await capture(p, 'Nur-Tab')
  eq(
    await p.locator('#save-hint').textContent(),
    'Nur in diesem Tab',
    'Ehrliche Meldung bei gesperrtem Speicher'
  )
  await act(p, 'script')
  const txt = await download(p, () => dialog(p, 'download'), 'txt')
  eq(txt.toString(), 'Krone vor dem Schließen sichern', 'Textdatei auch ohne Bibliothek')
  await act(p, 'backup', '.library')
  const data = await download(p, () => dialog(p, 'download-all'), 'json')
  ok(
    JSON.parse(data).scripts.some((d) => d.body === txt.toString()),
    'Temporärer Text steckt in der Sicherung'
  )
  const leave = p.waitForEvent('dialog')
  await p.close({ runBeforeUnload: true })
  const dlg = await leave
  eq(dlg.type(), 'beforeunload', 'Warnung vor Schließen während temporärer Arbeit')
  await dlg.dismiss()
}
export async function lostTab({ p, ctx, open, act, dialog, eq, ok, capture, download }) {
  await act(p, 'create', '.library')
  await p.locator('#title').fill('Vor dem Abbruch')
  await p.fill('#body', 'Zuletzt bestätigter Inhalt')
  await saved(p)
  const session = await ctx.newCDPSession(p)
  const lost = p.waitForEvent('crash')
  const current = 'Dieser Entwurf wurde noch nicht bestätigt.'
  const dirty = await p.evaluate((v) => {
    const n = document.querySelector('#body')
    n.value = v
    n.dispatchEvent(new Event('input', { bubbles: true }))
    return [
      document.querySelector('#saved').textContent,
      Object.keys(localStorage).some((k) => k.startsWith('leselicht.1.draft.'))
    ]
  }, current)
  eq(dirty, ['Speichert …', true], 'Entwurf vor der verzögerten Datenbanktransaktion')
  const now = Date.now()
  const request = session.send('Page.crash').catch(() => {})
  await lost
  await p.close().catch(() => {})
  await request
  const elapsed = Date.now() - now
  const fresh = await open()
  await seen(fresh, '#alert', 'Entwürfe')
  await capture(fresh, 'Wiederanlauf')
  await act(fresh, 'recover')
  await dialog(fresh, 'show-draft')
  eq(await fresh.locator('.preview').textContent(), current, 'Die Vorschau enthält den unbestätigten Text')
  await dialog(fresh, 'open-draft')
  await seen(fresh, '#body', current)
  await saved(fresh)
  await fresh.reload()
  await fresh.waitForSelector('.workspace')
  await act(fresh, 'backup', '.library')
  const data = await download(fresh, () => dialog(fresh, 'download-all'), 'json', 'Nach-Abbruch')
  const items = JSON.parse(data).scripts
  ok(
    [current, 'Zuletzt bestätigter Inhalt'].every(
      (value) => items.filter((s) => s.body === value).length === 1
    ),
    'Nach Rendererabsturz sind Entwurf und letzter Stand einzeln vorhanden',
    { elapsed }
  )
}
export const isolated = {
  fn: noStorage,
  init: async (c) =>
    c.addInitScript(() => {
      for (const name of ['indexedDB', 'localStorage'])
        Object.defineProperty(window, name, {
          get() {
            throw new DOMException('Privater Test', 'SecurityError')
          }
        })
    })
}

export async function fullStore({ p, act, download, capture, eq, ok }) {
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  await p.fill('#title', 'Sicherungsprobe')
  await p.fill('#body', 'Erster Satz.')
  await saved(p)
  await p.evaluate(() => {
    const native = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'docs') throw new DOMException('Prüflauf', 'QuotaExceededError')
      return native.apply(this, args)
    }
    window.resetStore = () => {
      IDBObjectStore.prototype.put = native
    }
  })
  const draft = 'Letzter Satz.\nMein Entwurf aus dem Editor.'
  await p.fill('#body', draft)
  await seen(p, '#alert', 'Speichern fehlgeschlagen')
  await capture(p, 'Schreibfehler')
  eq(
    await p.locator('#save-hint').textContent(),
    'Datei sichern',
    'Fehler sichtbar und dauerhafte Sicherung angeboten'
  )
  const file = await download(p, () => act(p, 'download', '#alert'), 'txt', 'Notkopie')
  eq(file.toString(), draft, 'Textdatei enthält die unbestätigte Änderung')
  ok(await p.locator('#alert').isVisible(), 'Meldung bleibt bis zur erfolgreichen Sicherung sichtbar')
  await p.evaluate(() => window.resetStore())
  await act(p, 'retry', '#alert')
  await saved(p)
  ok(!(await p.locator('#alert').isVisible()), 'Erneutes Speichern beendet die Fehlermeldung')
  await p.reload()
  await p.waitForSelector('.workspace')
  await act(p, 'edit', '.chooser')
  eq(
    await p.inputValue('#body'),
    draft,
    'Nach dem Schreiben ist derselbe Text auch nach Neustart vorhanden'
  )
}

export const firstWrite = {
  fn: noStorage,
  init: async (c) =>
    c.addInitScript(() => {
      const native = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'docs') throw new DOMException('Prüflauf', 'QuotaExceededError')
        return native.apply(this, args)
      }
    })
}
export async function readRetry({ p, act, download, eq, ok }) {
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  const text = 'Verfügbar, obwohl der Lesezugriff aussetzt.'
  await p.fill('#body', text)
  await saved(p)
  await p.evaluate(() => {
    const native = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (...args) {
      throw new DOMException('Vorübergehend nicht verfügbar', 'UnknownError')
    }
    window.resetStore = () => {
      IDBObjectStore.prototype.get = native
    }
  })
  await seen(p, '#alert', 'Speichern fehlgeschlagen', 4400)
  const file = await download(p, () => act(p, 'download', '#alert'), 'txt', 'Ohne-Lesezugriff')
  eq(file.toString(), text, 'Im Arbeitsspeicher verfügbarer Text bleibt als Datei sicherbar')
  await p.evaluate(() => window.resetStore())
  await act(p, 'retry', '#alert')
  await saved(p)
  ok(
    !(await p.locator('#alert').isVisible()),
    'Prüfung des wiederhergestellten Zugriffs auch ohne ausstehende Änderung'
  )
}

export async function dismissDraft({ p, act, dialog, eq, ok, capture, download }) {
  const initial = (await reading(p)).text
  await act(p, 'edit', '.chooser')
  await p.evaluate(() => {
    const native = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'docs') throw new DOMException('Prüflauf', 'QuotaExceededError')
      return native.apply(this, args)
    }
  })
  const draft = 'Diese lokale Probe wird bewusst verworfen.'
  await p.fill('#body', draft)
  await seen(p, '#alert', 'Speichern fehlgeschlagen')
  p.once('dialog', (d) => d.accept())
  await p.reload()
  await seen(p, '#alert', 'Ungesicherte Entwürfe')
  await act(p, 'later', '#alert')
  ok(!(await p.locator('#alert').isVisible()), 'Erinnerung verschoben')
  async function discard() {
    await act(p, 'script')
    await dialog(p, 'recover')
    await dialog(p, 'show-draft')
    eq(
      await p.locator('#sheet .preview').textContent(),
      draft,
      'Ausgewählter Entwurf steht weiterhin bereit'
    )
    await dialog(p, 'drop-draft')
  }
  await discard()
  await p.keyboard.press('Escape')
  await discard()
  await capture(p, 'Entwurf-verwerfen')
  await dialog(p, 'delete-draft')
  await seen(p, '#sheet', 'keine unbestätigten Entwürfe')
  await p.keyboard.press('Escape')
  await p.reload()
  await deck(p, 'idle')
  eq((await reading(p)).text, initial, 'Bestätigte Fassung bleibt unverändert')
  ok(!(await p.locator('#alert').isVisible()), 'Verworfener Entwurf taucht nach dem Neustart nicht auf')
  await act(p, 'script')
  eq(
    await p.locator('#sheet [data-action=recover]').count(),
    0,
    'Entwurfsaktion ohne vorhandene Entwürfe ausgeblendet'
  )
  await dialog(p, 'backup')
  const bytes = await download(p, () => dialog(p, 'download-all'), 'json', 'Verwerfen')
  const saved = JSON.parse(bytes.toString()).scripts
  ok(!saved.some((d) => d.body === draft) && saved.length === 3, 'Entwurf ist keine vierte Datei')
}
