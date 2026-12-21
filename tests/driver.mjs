import { chromium, webkit, firefox } from 'playwright'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'

const root = fileURLToPath(new URL('../', import.meta.url))
const input = resolve(process.env.QA_INPUT || join(root, 'index.html'))
export const artifact = resolve(process.env.QA_OUT || join(root, 'artifacts'))
export const url = pathToFileURL(join(artifact, 'Leselicht.html')).href
export const source = await readFile(input)
export const hash = createHash('sha256').update(source).digest('hex')
const filtered = (s) =>
  String(s)
    .replaceAll(input, 'index.html')
    .replaceAll(root, '/app/')
    .replaceAll(artifact, '/tests/')
    .replaceAll(process.env.HOME || '/absent-home', '~')
    .replace(/https?:\/\/(?:localhost|127\.0\.0\.1):\d+/g, 'http://localhost')
    .slice(0, 1420)
export async function server() {
  await mkdir(artifact, { recursive: true })
  await writeFile(fileURLToPath(url), source)
  const server = createServer((req, res) => {
    if (req.url !== '/') {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(source)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { http: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() }
}

export function browserOptions(engine, options = {}) {
  return {
    ...(engine === 'chromium' && process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
    headless: true,
    ...options
  }
}
export const engines = { chromium, webkit, firefox }
const prefix = (s) => s.replace(/[^\w.-]/g, '-')
export const btn = (name, s = '') => (s ? s + ' ' : '') + '[data-action="' + name + '"]'
export const sleepUI = (p, ms = 200) => p.waitForTimeout(ms)
export async function deck(p, state, ms = 3000) {
  await p.locator('.deck[data-state="' + state + '"]').waitFor({ state: 'visible', timeout: ms })
}
export async function reading(p) {
  return p.evaluate(() => {
    const q = (s) => document.querySelector(s)
    const r = q('.reader-line.current')
    return {
      state: q('.deck')?.dataset.state,
      elapsed: q('.elapsed')?.textContent,
      time: +q('.seek')?.value,
      total: +q('.seek')?.max,
      rate: +q('.speed')?.textContent,
      text: r?.textContent,
      line: Number(r?.dataset.line),
      chapter: q('.chapter span')?.textContent,
      remaining: q('.total')?.textContent,
      caption: q('.light')?.textContent,
      first: q('.reader-line')?.textContent
    }
  })
}
export async function seen(p, selector, value, ms = 3500) {
  await p.waitForFunction(
    ([selector, value]) => {
      const n = document.querySelector(selector)
      return n && (n.textContent.includes(value) || n.value === value)
    },
    [selector, value],
    { timeout: ms }
  )
}
export async function saved(p) {
  await seen(p, '#saved', 'Lokal gespeichert')
}
export async function shots(p, name, folder) {
  await p.screenshot({ path: join(folder, prefix(name) + '.png'), animations: 'disabled' })
}

export async function runCase(engine, browser, name, where, suite, extra = {}) {
  const label = [engine, name, where.startsWith('file') ? 'file' : 'http'].join('-')
  const dir = join(artifact, label)
  await mkdir(dir, { recursive: true })
  const log = {
    engine,
    version: browser.version(),
    name,
    source: where.startsWith('file') ? 'Datei' : 'HTTP lokal',
    sha256: hash,
    steps: [],
    errors: [],
    external: [],
    devices: [],
    results: [],
    passed: false
  }
  let ctx, p
  const ok = (v, label, detail = '') => {
    log.results.push({ label, ok: !!v, detail })
    assert.ok(v, label + ' · ' + JSON.stringify(detail).slice(0, 460))
  }
  const eq = (actual, target, label) => ok(isDeepStrictEqual(actual, target), label, { actual, target })
  const open = async ({ view = 'read' } = {}) => {
    const page = await ctx.newPage()
    p = page
    await page.goto(where, { waitUntil: 'load' })
    await page.waitForSelector('.workspace')
    if (view === 'read') await deck(page, 'idle').catch(async () => page.waitForSelector('.deck'))
    return page
  }
  const act = async (page, key, scope = '') => {
    const loc = page.locator(btn(key, scope)).filter({ visible: true })
    const el = await loc
      .first()
      .evaluate((b) => [b.getAttribute('aria-label') || b.textContent.trim().slice(0, 72), b.title])
      .catch(() => null)
    log.steps.push({ key, scope, name: el?.[0] || '' })
    await loc.click()
  }
  const dialog = async (page, key) => act(page, key, '#sheet')
  const download = async (page, action, ext, stem = 'download') => {
    const [obj] = await Promise.all([page.waitForEvent('download'), action()])
    const filename = obj.suggestedFilename()
    ok(filename.toLowerCase().endsWith('.' + ext), 'Download mit passender Endung', filename)
    const target = join(dir, prefix(stem) + '.' + ext)
    await obj.saveAs(target)
    const data = await readFile(target)
    ok(data.length > 0, 'Download enthält Daten', {
      bytes: data.length,
      sha256: createHash('sha256').update(data).digest('hex')
    })
    return data
  }
  const capture = async (page, key) => shots(page, key, dir)
  try {
    ctx = await browser.newContext({
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
      viewport: { width: 1360, height: 840 },
      colorScheme: 'light',
      acceptDownloads: true,
      ...extra.context
    })
    ctx.setDefaultTimeout(5200)
    ctx.setDefaultNavigationTimeout(8500)
    ctx.on('page', (pg) => {
      pg.on('pageerror', (err) => log.errors.push(filtered(err.stack || err.message)))
      pg.on('console', (msg) => {
        if (msg.type() === 'error') log.errors.push(filtered(msg.text()).slice(0, 280))
      })
      pg.on('crash', () => {
        if (!extra.crash) log.errors.push('Unerwarteter Tababsturz')
      })
    })
    log.trustedActions = []
    await ctx.exposeBinding('__testAction', (_, o) => {
      log.trustedActions.push(o)
    })
    await ctx.addInitScript(() => {
      for (const type of ['click', 'change', 'keydown'])
        window.addEventListener(
          type,
          (e) => {
            if (!e.isTrusted) return
            const control = e.target?.closest?.('[data-action],[data-setting]')
            const action = control?.dataset.action || control?.dataset.setting
            const key =
              type === 'keydown' &&
              !e.target?.closest?.('input,textarea') &&
              [
                'ArrowDown',
                'ArrowUp',
                'ArrowLeft',
                'ArrowRight',
                'PageDown',
                'PageUp',
                'Home',
                'End',
                'Escape',
                'Enter',
                ' ',
                'f',
                'v',
                'm'
              ].includes(e.key)
                ? e.key
                : ''
            if (type === 'keydown' ? !key : !action) return
            window.__testAction({ type, action: action || '', key }).catch(() => {})
          },
          true
        )
    })
    await ctx.exposeBinding('__deviceUse', (_, o) => {
      log.devices.push(o)
    })
    await ctx.route('**/*', async (r) => {
      const location = r.request().url()
      if (location === where || /^(about|data|blob):/.test(location)) return r.continue()
      log.external.push(filtered(location).slice(0, 96))
      await r.abort()
    })
    // This guard is present only in this test context. It never gives a real device to the page.
    await ctx.addInitScript(
      ({ voice }) => {
        const nav = navigator.mediaDevices
        if (!nav) return
        const real = nav.getUserMedia?.bind(nav)
        if (!real) return
        const device = async (o) => {
          await window.__deviceUse(o)
          if (!voice || o.video || !o.audio)
            throw new DOMException('Gerät im Prüflauf gesperrt', 'NotAllowedError')
          const stream = await real(o)
          window.__meterHistory ??= []
          window.__meterHistory.push(stream)
          return stream
        }
        Object.defineProperty(navigator, 'mediaDevices', {
          value: { getUserMedia: device },
          configurable: true
        })
      },
      { voice: !!extra.voice }
    )
    if (extra.init) await extra.init(ctx)
    p = await open()
    await suite({ ctx, p, open, act, dialog, eq, ok, log, dir, capture, download, engine, where })
    eq(log.errors, [], 'Keine Laufzeit- oder Konsolenfehler')
    eq(log.external, [], 'Kein externer Seitenaufruf')
    if (!extra.voice && !extra.denyVoice) eq(log.devices, [], 'Kein Gerätezugriff')
    else
      ok(
        log.devices.every((o) => o.video === false && o.audio),
        'Nur ausdrücklich angefragter, isolierter Audiozugriff',
        log.devices.length
      )
    log.passed = true
  } catch (e) {
    log.failure = filtered(e.stack || e.message)
    if (p && !p.isClosed()) await capture(p, 'Fehler').catch(() => {})
    console.error(label, log.failure.slice(0, 510), log.errors.slice(0, 1))
  } finally {
    await ctx?.close().catch(() => {})
    await writeFile(join(dir, 'result.json'), JSON.stringify(log, null, 2) + '\n')
  }
  console.log(
    log.passed ? 'OK' : 'FEHLER',
    label,
    log.results.filter((r) => r.ok).length,
    'Prüfungen',
    log.steps.length,
    'Aktionen'
  )
  return log
}
