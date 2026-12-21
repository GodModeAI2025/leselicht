import { createRequire } from 'node:module'
import { btn, deck, reading, seen, saved, sleepUI } from './driver.mjs'
const require = createRequire(import.meta.url)

async function dimensions(p, area = '.workspace') {
  return p.evaluate((area) => {
    const main = document.querySelector(area)
    const buttons = [],
      wide = [],
      small = [],
      occluded = [],
      badText = []
    const round = (x) => Math.round(x * 10) / 10
    const screen = {
      width: innerWidth,
      height: innerHeight,
      font: getComputedStyle(document.documentElement).fontSize
    }
    for (const n of main.querySelectorAll(
      'button,a,input:where(:not([type=hidden])),select,textarea,summary'
    )) {
      const r = n.getBoundingClientRect()
      if (!r.width || !r.height || (!n.checkVisibility?.() && typeof n.checkVisibility === 'function'))
        continue
      const name =
        n.dataset.action ||
        n.dataset.setting ||
        n.id ||
        n.getAttribute('aria-label') ||
        n.className ||
        n.tagName
      const id =
        name + ': ' + round(r.x) + '/' + round(r.y) + ' ' + round(r.width) + ' × ' + round(r.height)
      buttons.push(name)
      const clips = n.closest('.sheet-body,.option-body,.documents,.edit-sheet,.library')
      if (
        r.left < -0.75 ||
        r.right > innerWidth + 0.75 ||
        (!clips && (r.top < -0.75 || r.bottom > innerHeight + 0.75))
      )
        wide.push(id)
      if (!n.disabled && Math.min(r.width, r.height) < 23.95 && !n.matches('input[type=checkbox]'))
        small.push(id)
      const cx = r.x + r.width / 2,
        cy = r.y + r.height / 2
      const cr = clips?.getBoundingClientRect()
      if (
        cx > 0 &&
        cx < innerWidth &&
        cy > 0 &&
        cy < innerHeight &&
        (!cr || (cy > cr.y + 2 && cy < cr.bottom - 2))
      ) {
        const a = document.elementFromPoint(cx, cy)
        if (!n.contains(a) && !n.matches(':disabled,.surface') && !a?.closest('#toast'))
          occluded.push(id + ' ' + a?.tagName + ' ' + (a?.className?.baseVal || a?.className || ''))
      }
      if (!n.matches('button') || n.classList.contains('surface')) continue
      for (const node of n.querySelectorAll('span:not(:empty),strong,small')) {
        const cl = getComputedStyle(node)
        if (cl.display === 'none' || cl.textOverflow === 'ellipsis' || node.closest('.chapter,.pick'))
          continue
        for (const text of node.childNodes) {
          if (text.nodeType !== 3 || !text.nodeValue.trim()) continue
          const range = document.createRange()
          range.selectNodeContents(text)
          for (const box of range.getClientRects())
            if (
              box.width &&
              (box.left < r.left - 1.6 ||
                box.right > r.right + 1.6 ||
                box.top < r.top - 2 ||
                box.bottom > r.bottom + 2)
            )
              badText.push(id + ' ' + text.nodeValue.slice(0, 20))
        }
      }
    }
    const doc = document.documentElement
    return {
      screen,
      buttons: buttons.length,
      wide,
      small,
      occluded,
      badText,
      documentOverflow: doc.scrollWidth > innerWidth || doc.scrollHeight > innerHeight + 1
    }
  }, area)
}
async function record(env, scope, area) {
  const { p, log, capture } = env
  await sleepUI(p, 125)
  const sample = await dimensions(p, area)
  const key = scope + '-' + sample.screen.width + '-' + sample.screen.height
  const bad =
    sample.documentOverflow || ['wide', 'small', 'occluded', 'badText'].some((k) => sample[k].length)
  if (bad || (!area && [320, 390, 1024, 1360].includes(sample.screen.width))) await capture(p, key)
  log.metrics.push({ key, bad, ...sample })
}
export async function layout(env) {
  const { act, p, eq, log, ok } = env
  log.metrics = []
  for (const colorScheme of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const size = [
      [320, 590],
      [390, 844],
      [768, 1024],
      [820, 900],
      [899, 620],
      [900, 665],
      [1024, 768],
      [1100, 640],
      [1200, 820],
      [1360, 844],
      [844, 390],
      [667, 375]
    ]
    for (const [width, height] of size) {
      const narrow = width < 900
      const toolbar = narrow ? '.mobile' : '.chooser'
      const tab = (k) => act(p, k, toolbar)
      await p.setViewportSize({ width, height })
      await tab('read')
      await record(env, colorScheme + '-lesen')
      await tab('edit')
      await record(env, colorScheme + '-schreiben')
      await tab('read')
      if (narrow) {
        await tab('library')
        await record(env, colorScheme + '-bibliothek')
        await tab('options')
        await record(env, colorScheme + '-optionen')
        await tab('read')
      } else {
        await act(p, 'options', '#stage')
        await record(env, colorScheme + '-lesen-panel')
        await tab('edit')
        await record(env, colorScheme + '-schreiben-panel')
        await act(p, 'close-options')
        await tab('read')
      }
      for (const [k, s] of [
        ['pace', '#stage'],
        ['window', '.toolbar']
      ]) {
        if (![320, 390, 844, 900, 1360].includes(width)) continue
        await act(p, k, s)
        await record(env, colorScheme + '-' + k, '#sheet')
        await p.keyboard.press('Escape')
      }
    }
  }
  await p.setViewportSize({ width: 1024, height: 740 })
  await p.evaluate(() => {
    document.documentElement.style.fontSize = '135%'
  })
  await record(env, '135-lesen')
  await act(p, 'options', '#stage')
  await record(env, '135-optionen')
  await act(p, 'close-options')
  await p.setViewportSize({ width: 390, height: 830 })
  await record(env, '135-mobil')
  const problem = log.metrics.filter((m) => m.bad)
  log.visibleCount = log.metrics.reduce((n, r) => n + r.buttons, 0)
  eq(
    problem.map((m) => m.key),
    [],
    'Geometrie, Textgrenzen und erreichbare Aktionsmitten in ' + log.metrics.length + ' Ansichten'
  )
  ok(log.visibleCount > 1000, 'Mehr als 1.000 vorliegende Bedienelemente gemessen', log.visibleCount)
}
export const axe = {
  engines: ['chromium'],
  init: async (c) => c.addInitScript({ path: require.resolve('axe-core/axe.min.js') }),
  fn: async (env) => {
    const { p, act, dialog, eq, log, capture } = env
    log.axe = []
    const run = async (label) => {
      await sleepUI(p, 205)
      const record = await p.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: {
            type: 'tag',
            values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']
          },
          resultTypes: ['violations', 'incomplete']
        })
        return {
          version: r.testEngine.version,
          passed: r.passes.length,
          incomplete: r.incomplete.map((x) => x.id),
          violations: r.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map((n) => [n.target, n.failureSummary])
          }))
        }
      })
      log.axe.push({ label, ...record })
      if (record.violations.length) await capture(p, 'axe-' + label)
    }
    for (const color of ['light', 'dark']) {
      await p.emulateMedia({ colorScheme: color })
      await p.setViewportSize({ width: 1360, height: 840 })
      await act(p, 'read', '.chooser')
      await run(color + '-lesen')
      await act(p, 'options', '#stage')
      await run(color + '-optionen')
      await act(p, 'close-options')
      await act(p, 'edit', '.chooser')
      await run(color + '-editor')
      await act(p, 'script')
      await run(color + '-menue')
      await dialog(p, 'privacy')
      await run(color + '-hinweise')
      await p.keyboard.press('Escape')
      await act(p, 'read', '.chooser')
      await act(p, 'pace')
      await dialog(p, 'measure')
      await run(color + '-messung')
      await p.keyboard.press('Escape')
      await act(p, 'chapters')
      await run(color + '-marken')
      await p.keyboard.press('Escape')
      await p.setViewportSize({ width: 375, height: 812 })
      for (const k of ['library', 'options', 'edit', 'read']) {
        await act(p, k, '.mobile')
        await run(color + '-mobil-' + k)
      }
    }
    eq(
      log.axe.filter((x) => x.violations.length).map((x) => [x.label, x.violations.map((v) => v.id)]),
      [],
      'Automatische Zugänglichkeitsprüfung'
    )
  }
}

export async function colors({ act, p, capture, log, eq, ok }) {
  log.colors = []
  await act(p, 'options', '#stage')
  for (const mode of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme: mode })
    for (const name of ['night', 'cream', 'paper', 'green']) {
      await p.locator('.swatch[data-key="' + name + '"]').click()
      await p.locator('.deck[data-palette="' + name + '"]').waitFor()
      await sleepUI(p, 120)
      const colors = await p.evaluate(() => {
        const css = (q, k) => getComputedStyle(document.querySelector(q)).getPropertyValue(k).trim()
        const ink = (q, k = 'color') => css(q, k)
        const fill = (q) => ink(q, 'background-color')
        const luminance = (s) => {
          const list = s.startsWith('#')
            ? s.length === 4
              ? Array.from(s.slice(1), (a) => parseInt(a + a, 16))
              : s
                  .slice(1)
                  .match(/../g)
                  .map((a) => parseInt(a, 16))
            : s.match(/\d+(?:\.\d+)?/g).map(Number)
          if (!list || list.length < 3 || (list.length === 4 && list[3] !== 1))
            throw Error('Kein deckender Farbwert ' + s)
          return list
            .slice(0, 3)
            .map((v, i) => {
              const a = v / 255
              return (
                (a <= 0.04045 ? a / 12.92 : Math.pow((a + 0.055) / 1.055, 2.4)) *
                [0.2126, 0.7152, 0.0722][i]
              )
            })
            .reduce((a, b) => a + b, 0)
        }
        const test = (label, f, b) => {
          const values = [luminance(f), luminance(b)].sort((a, b) => a - b)
          return { label, f, b, ratio: Math.floor(((values[1] + 0.05) / (values[0] + 0.05)) * 100) / 100 }
        }
        const page = fill('.deck'),
          focus = fill('.band')
        return [
          test('Sprechtext', ink('.current'), page),
          test('Leselinie', ink('.current'), focus),
          test('Betonung', ink('.deck', '--emphasis'), page),
          test('Betonung an der Linie', ink('.deck', '--emphasis'), focus),
          test('Gelesen', ink('.deck', '--past'), page),
          test('Gelesen an der Linie', ink('.deck', '--past'), focus),
          test('Abschnitt', ink('.chapter'), fill('.chapter')),
          test('Bereit', ink('.light'), fill('.light')),
          test('Skript', ink('.selected strong'), fill('.selected .pick')),
          test('Skriptdauer', ink('.selected small'), fill('.selected .pick')),
          test('Suchtext', ink('.find input', '--placeholder'), fill('.find')),
          test('Überschrift', ink('h1#current-title'), fill('body')),
          test('Unterzeile', ink('#subtitle'), fill('body')),
          test('Tempo', ink('.speed'), fill('.pace')),
          test('Einheit', ink('.pace-value small'), fill('.pace')),
          test('Dauer', ink('.total'), fill('.console')),
          test('Lesestart', ink('.run'), fill('.run')),
          test('Anzeige', ink('.metric output'), fill('fieldset')),
          test('Hinweis', ink('#effective'), fill('fieldset'))
        ]
      })
      log.colors.push({ mode, name, colors })
      await capture(p, mode + '-' + name)
    }
  }
  const pairs = log.colors.flatMap(({ mode, name, colors }) =>
    colors.map((t) => ({ ...t, scheme: mode + ' ' + name }))
  )
  eq(
    pairs.filter((c) => c.ratio < 4.5),
    [],
    'Alle gemessenen Paare erreichen 4,5 zu 1'
  )
  ok(pairs.length >= 150, 'Lesefarben und beide Systemdarstellungen', pairs.length)
}

export async function touch({ p, act, eq, ok, capture, engine }) {
  const tap = async (sel) => p.locator(sel).filter({ visible: true }).tap()
  const tab = (k) => tap(btn(k, '.mobile'))
  const click = (k) => tap(btn(k, '#stage'))
  const point = await p.locator('.surface').boundingBox()
  const center = { x: point.x + point.width / 2, y: point.y + point.height * 0.42 }
  await p.touchscreen.tap(center.x, center.y)
  await deck(p, 'count')
  await p.touchscreen.tap(center.x, center.y)
  await deck(p, 'paused')
  eq((await reading(p)).time, 0, 'Tippen startet und bricht den Vorlauf ab')
  await click('ahead')
  ok((await reading(p)).time > 4.9, 'Vorspulen auf dem Touchscreen')
  await click('pace')
  await tap('#sheet [data-key="160"]')
  await tap('#sheet .wide')
  eq((await reading(p)).rate, 160, 'Tempoauswahl per Tipp')
  await click('mirror')
  await p.waitForFunction(() =>
    getComputedStyle(document.querySelector('.scroll')).transform.startsWith('matrix(-1')
  )
  await capture(p, 'Mobil-gespiegelt')
  await click('mirror')
  await tab('options')
  await tap('.swatch[data-key=cream]')
  await p.locator('#setting-countdown').selectOption('0')
  await tab('read')
  eq(await p.locator('.deck').getAttribute('data-palette'), 'cream', 'Lesefarben angewandt')
  await tab('library')
  await tap('.library [data-action=create]')
  await p.fill('#title', 'Beim Sonnenaufgang')
  await p.fill('#body', 'Erste Zeile.\nZweite Zeile.\nNoch eine Zeile.\nLetzte Zeile.')
  await saved(p)
  await p.locator('#body').evaluate((n) => n.setSelectionRange(13, 13))
  await tap('#editor [data-action=here]')
  await capture(p, 'Mobil-Cursor')
  eq((await reading(p)).text, 'Zweite Zeile.', 'Mobiler Sprung ab dem Cursor')
  await click('focus')
  ok(!(await p.locator('.mobile').isVisible()), 'Mobil ohne Ablenkung')
  await p.touchscreen.tap(center.x, center.y)
  await deck(p, 'play')
  await sleepUI(p, 450)
  await p.touchscreen.tap(center.x, center.y)
  await deck(p, 'paused')
  const pos = (await reading(p)).time
  const viewport = p.viewportSize()
  await p.setViewportSize({ width: viewport.height, height: viewport.width })
  await sleepUI(p, 180)
  await capture(p, 'Mobil-Quer')
  eq((await reading(p)).time, pos, 'Leseposition beim Wechsel ins Querformat')
  await click('focus')
  await tab('library')
  await capture(p, 'Mobil-Quer-Skripte')
  await p.locator('.pick').filter({ hasText: 'Sprechprobe' }).tap()
  await seen(p, '#current-title', 'Sprechprobe')
  eq((await reading(p)).chapter, 'Ankommen', 'Skript aus Bibliothek im Querformat')
  await p.setViewportSize(viewport)
  if (engine === 'chromium') {
    const c = await p.context().newCDPSession(p)
    await sleepUI(p, 180)
    const r = await p.locator('.surface').boundingBox()
    const x = r.x + r.width * 0.5,
      y = r.y + r.height * 0.66
    for (let i = 0; i < 15; i++)
      await c.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y: y - i * 8 }]
      })
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const swiped = await reading(p)
    ok(
      swiped.time > 0 && swiped.state === 'paused',
      'Wischbewegung verschiebt den Text ohne versehentlichen Start',
      swiped
    )
    await c.detach()
  }
}

export async function targets({ p, act, eq, log, capture }) {
  log.areas = []
  async function sample(view, selector = '.workspace') {
    await sleepUI(p, 100)
    const details = await p.evaluate(
      (sel) =>
        Array.from(
          document
            .querySelector(sel)
            .querySelectorAll('button,a,input:not([type=hidden]),select,summary,textarea')
        ).flatMap((n) => {
          const r = (n.closest('label.toggle,label.find') || n).getBoundingClientRect()
          if (!r.width || !r.height || n.disabled) return []
          const key =
            n.dataset.action || n.dataset.setting || n.id || n.getAttribute('aria-label') || n.tagName
          return [
            {
              key,
              width: Math.floor(r.width * 10 + 0.01) / 10,
              height: Math.floor(r.height * 10 + 0.01) / 10
            }
          ]
        }),
      selector
    )
    const small = details.filter((r) => Math.min(r.width, r.height) < 43.9)
    log.areas.push({ view, width: p.viewportSize().width, details, small })
    if (small.length) await capture(p, view + '-' + p.viewportSize().width)
  }
  for (const width of [320, 390, 768]) {
    await p.setViewportSize({ width, height: width === 320 ? 590 : 844 })
    for (const name of ['library', 'options', 'edit', 'read']) {
      await act(p, name, '.mobile')
      await sample(name)
    }
    for (const entry of ['pace', 'chapters', 'window', 'script']) {
      await act(p, entry)
      await sample(entry, '#sheet')
      if (entry === 'pace') {
        await act(p, 'measure', '#sheet')
        await sample('messung', '#sheet')
      }
      await p.keyboard.press('Escape')
    }
    await act(p, 'focus', '#stage')
    await sample('focus')
    await p.keyboard.press('Escape')
  }
  const errors = log.areas.filter((a) => a.small.length)
  eq(
    errors.map((r) => [r.width, r.view, r.small]),
    [],
    'Bedienflächen in den gemessenen Hochformaten erreichen 44 × 44 CSS-Pixel'
  )
}
