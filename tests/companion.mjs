import { btn, deck, reading, seen, sleepUI } from './driver.mjs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function windowPair({ ctx, p, act, dialog, eq, ok, capture, log }) {
  const main = (k) => act(p, k, '.toolbar')
  await act(p, 'options', '#stage')
  await p.locator('#setting-countdown').selectOption('0')
  await act(p, 'close-options')
  log.windows = []
  for (const kind of ['open-window', 'float']) {
    await main('window')
    if (!(await p.locator(btn(kind, '#sheet')).count())) {
      ok(
        kind === 'float' && (await p.locator('.inline-notice').innerText()).includes('nicht verfügbar'),
        'Alternative bei fehlender Vordergrundfunktion'
      )
      log.windows.push({ kind, supported: false })
      await p.keyboard.press('Escape')
      continue
    }
    const [pop] = await Promise.all([ctx.waitForEvent('page'), dialog(p, kind)])
    await pop.locator('#companion .reader-line.current').waitFor()
    await seen(p, '.lift', 'Fenster aktiv')
    if (kind === 'float')
      ok(
        await p.evaluate(
          () => documentPictureInPicture.window?.document.querySelector('#companion') !== null
        ),
        'Document Picture-in-Picture wirklich aktiv'
      )
    const go = (k) => act(pop, k)
    const left = await reading(p),
      right = await reading(pop)
    eq([right.rate, right.time], [left.rate, left.time], kind + ' · Identischer Anfang')
    const info = { kind, supported: true, widths: [], deviation: [] }
    for (const [width, height] of [
      [870, 510],
      [440, 310],
      [333, 218],
      [620, 268],
      [720, 328]
    ]) {
      await pop.setViewportSize({ width, height })
      await sleepUI(pop, 155)
      await capture(pop, kind + '-' + width)
      const visual = await pop.evaluate(() => {
        const r = document.querySelector('.reader-line.current')?.getBoundingClientRect()
        const c = document.querySelector('.console').getBoundingClientRect()
        const targets = []
        for (const n of document.querySelectorAll('button:not(.surface),.seek')) {
          const t = n.getBoundingClientRect()
          if (!t.width || !t.height) continue
          const x = t.x + t.width / 2,
            y = t.y + t.height / 2
          if (
            !n.contains(document.elementFromPoint(x, y)) ||
            t.left < -0.5 ||
            t.right > innerWidth + 0.5 ||
            t.top < -0.5 ||
            t.bottom > innerHeight + 0.5
          )
            targets.push(n.getAttribute('aria-label'))
        }
        return {
          width: innerWidth,
          height: innerHeight,
          lineBottom: r.bottom,
          bar: c.top,
          targets,
          overflow: document.documentElement.scrollWidth > innerWidth
        }
      })
      info.widths.push(visual)
      ok(
        visual.targets.length === 0 && visual.lineBottom <= visual.bar + 1 && !visual.overflow,
        'Lesefenster mit freier Zeile und erreichbaren Tasten bei ' + width,
        visual
      )
    }
    await go('pace')
    await pop.locator('#p-rate').press('ArrowRight')
    eq((await reading(p)).rate, left.rate + 1, 'Tempo aus eigenem Fenster im Hauptfenster')
    await go('close-tempo')
    ok(!(await pop.locator('#p-rate').isVisible()), 'Tempoeinstellung zu')
    const size = () =>
      pop.locator('.reader-line.current').evaluate((n) => parseFloat(getComputedStyle(n).fontSize))
    const old = await size()
    await go('small')
    await pop.waitForFunction(
      (v) => parseFloat(getComputedStyle(document.querySelector('.reader-line.current')).fontSize) < v,
      old
    )
    await go('big')
    await sleepUI(pop, 100)
    ok(Math.abs((await size()) - old) < 0.2, 'Schrift kleiner und größer im Lesefenster')
    await go('play')
    await deck(p, 'play')
    await sleepUI(pop, 470)
    await p.bringToFront()
    await sleepUI(pop, 450)
    await pop.bringToFront()
    await sleepUI(pop, 420)
    const now = await reading(p)
    ok(now.time > left.time + 0.6, 'Lesefenster treibt den Lauf', now.time)
    for (let i = 0; i < 4; i++) {
      const [mainTime, popTime] = await Promise.all([reading(p), reading(pop)])
      info.deviation.push(Math.abs(mainTime.time - popTime.time))
      await sleepUI(p, 110)
    }
    ok(
      info.deviation.every((t) => t < 0.22),
      'Keine abweichende Anzeige über 220 ms bei getrennten Messungen',
      info.deviation
    )
    await pop.mouse.move(350, 114)
    await pop.mouse.move(355, 118)
    await pop.waitForSelector('.deck.quiet', { timeout: 4400 })
    await capture(pop, kind + '-Nur-Text')
    await go('surface')
    await deck(p, 'paused')
    const stopped = await reading(p)
    eq((await reading(pop)).time, stopped.time, 'Klick im Lesefenster pausiert beide an derselben Stelle')
    await act(p, 'next', '#stage')
    const mark = await reading(p)
    eq((await reading(pop)).time, mark.time, 'Abschnittswechsel aus dem Hauptfenster übernommen')
    await pop.locator('.surface').focus()
    await pop.keyboard.press('ArrowRight')
    ok(
      Math.abs((await reading(p)).time - mark.time - 5) < 0.001,
      'Pfeiltaste im Lesefenster steuert die Hauptuhr'
    )
    await main('window')
    await dialog(p, 'raise')
    ok(!pop.isClosed() && ctx.pages().length === 2, 'Fensterverwaltung verwendet dieselbe Ansicht')
    await go('play')
    await deck(p, 'play')
    await sleepUI(pop, 120)
    if (kind === 'float') await pop.close()
    else
      await go('detach').catch((err) => {
        // Firefox tears down the browsing context before Playwright has returned from click.
        if (!pop.isClosed() || !err.message.includes('has been closed')) throw err
      })
    await deck(p, 'paused')
    await seen(p, '.lift', 'Lesefenster')
    ok(pop.isClosed() && ctx.pages().length === 1, 'Schließen pausiert und entfernt Fenster · ' + kind)
    await act(p, 'home')
    log.windows.push(info)
  }
}
export async function deny({ p, act, dialog, eq, ok, log, engine }) {
  const denial = await p.evaluate(() => {
    const media = navigator.mediaDevices
    if (!media?.getUserMedia) return null
    const reject = async (opts) => {
      await window.__deviceUse(opts)
      throw new DOMException('Privater Test', 'NotAllowedError')
    }
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: reject },
      configurable: true
    })
    return { blocked: navigator.mediaDevices.getUserMedia === reject, binding: typeof window.__deviceUse }
  })
  if (denial)
    ok(denial.blocked && denial.binding === 'function', 'Geräte in diesem Test explizit gesperrt', denial)
  await act(p, 'options', '#stage')
  await p.locator('#setting-countdown').selectOption('0')
  await act(p, 'voice', '#options')
  if (await p.locator(btn('toggle-mic', '#sheet')).count()) {
    await dialog(p, 'toggle-mic')
    eq(log.devices.length, 0, 'Einrichten fordert kein Mikrofon an')
    await act(p, 'close-options')
    await act(p, 'play')
    await seen(p, '#toast', 'Mikrofon nicht verfügbar')
    await deck(p, 'paused')
    eq(log.devices.length, 1, 'Abgewiesener Versuch nur einmal')
    ok(!(await p.locator('.voiceicon').isVisible()), 'Mikrofonanzeige nach Ablehnung aus')
    await act(p, 'play')
    await deck(p, 'play')
    await sleepUI(p, 380)
    ok((await reading(p)).time > 0.2, 'Manueller Lauf trotz Ablehnung')
    eq(log.devices.length, 1, 'Keine wiederholte Anfrage')
    await act(p, 'play')
  } else {
    ok(
      (await p.locator('#sheet').textContent()).includes('nicht verfügbar'),
      'Funktion klar als nicht verfügbar ausgewiesen',
      engine
    )
  }
}
export async function fakeAudio(folder) {
  const sampleRate = 48000,
    seconds = 8,
    bytes = sampleRate * 2 * seconds
  const wav = Buffer.alloc(44 + bytes)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(bytes + 36, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(bytes, 40)
  for (let i = 0; i < sampleRate * seconds; i++) {
    const t = i / sampleRate
    if ((t > 1 && t < 2.35) || (t > 4.5 && t < 6.6))
      wav.writeInt16LE(Math.round(18000 * Math.sin((i / sampleRate) * 2 * Math.PI * 330)), 44 + 2 * i)
  }
  const path = join(folder, 'Testton.wav')
  await writeFile(path, wav)
  return [
    '--use-fake-device-for-media-stream',
    '--use-file-for-fake-audio-capture=' + path,
    '--use-fake-ui-for-media-stream'
  ]
}
export async function meter({ p, act, dialog, eq, ok, log, capture }) {
  await act(p, 'options', '#stage')
  await p.locator('#setting-countdown').selectOption('0')
  await act(p, 'voice', '#options')
  await p.locator('#setting-hold').press('Home')
  await p.locator('#setting-sensitivity').press('ArrowRight')
  eq(log.devices.length, 0, 'Keine Anfrage vor dem Start')
  await dialog(p, 'toggle-mic')
  await act(p, 'close-options')
  await act(p, 'play')
  await deck(p, 'play')
  await seen(p, '.light', 'Hört zu')
  eq((await reading(p)).time, 0, 'Warten auf den ersten synthetischen Ton')
  await seen(p, '.light', 'Läuft')
  await p.waitForFunction(() => +document.querySelector('.seek').value > 0.58)
  await seen(p, '.light', 'Hört zu')
  const quiet = await reading(p)
  await capture(p, 'Pegel')
  await sleepUI(p, 520)
  eq((await reading(p)).time, quiet.time, 'Stille hält nach eingestelltem Nachlauf an')
  await seen(p, '.light', 'Läuft')
  await sleepUI(p, 350)
  const back = await reading(p)
  ok(back.time > quiet.time + 0.18, 'Nächster Ton setzt den Lauf fort', {
    quiet: quiet.time,
    after: back.time
  })
  await act(p, 'play')
  await deck(p, 'paused')
  const tracks = () =>
    p.evaluate(() => window.__meterHistory.flatMap((s) => s.getTracks().map((t) => [t.kind, t.readyState])))
  eq(await tracks(), [['audio', 'ended']], 'Pausieren hat den einzelnen Tonkanal freigegeben')
  await act(p, 'play')
  await deck(p, 'play')
  await act(p, 'disarm')
  await deck(p, 'paused')
  eq(
    await tracks(),
    [
      ['audio', 'ended'],
      ['audio', 'ended']
    ],
    'Ausschalten gibt den Kanal erneut frei'
  )
  eq(log.devices.length, 2, 'Nur die beiden bestätigten Starts fragten Audio an')
}

export async function clearance({ ctx, p, act, dialog, capture, log, eq }) {
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  await p.fill('#title', 'An der Kamera')
  await p.fill(
    '#body',
    '# Aufnahme\n[Regie: Kurz durchatmen]\nKamera bereit. Hinter dem Licht fällt der Blick in einen stillen Wald.\nWir lesen mit dem Blick in Richtung Kamera.'
  )
  await seen(p, '#saved', 'Lokal gespeichert')
  await act(p, 'read', '.chooser')
  await act(p, 'window', '.toolbar')
  const [pop] = await Promise.all([ctx.waitForEvent('page'), dialog(p, 'open-window')])
  await pop.locator('#companion .reader-line.current').waitFor()
  await p.bringToFront()
  await act(p, 'options', '#stage')
  log.clearance = []
  const viewports = [
    [333, 218],
    [620, 268],
    [440, 310],
    [720, 328],
    [465, 355],
    [870, 510],
    [280, 185]
  ]
  for (const style of ['normal', 'gross']) {
    if (style === 'gross') {
      await p.locator('#setting-size').press('End')
      await p.locator('#setting-leading').press('End')
    }
    for (const cue of ['oben', 'unten']) {
      await p.locator('#setting-cue').press(cue === 'oben' ? 'Home' : 'End')
      const pref = await p.locator('#setting-cue').inputValue()
      eq(pref, cue === 'oben' ? '12' : '80', 'Gewünschte Leselinie · ' + cue)
      for (const [w, h] of viewports) {
        await pop.setViewportSize({ width: w, height: h })
        await sleepUI(pop, 130)
        const result = await pop.evaluate(() => {
          const find = (s) => document.querySelector(s)
          const band = find('.band').getBoundingClientRect()
          const r = find('.reader-line.current').getBoundingClientRect()
          const clashes = []
          const bars = {}
          for (const css of ['.console', '.live-tools', '.stage-name', '.cue-note', '.cue-msg']) {
            const n = find(css),
              t = n.getBoundingClientRect()
            if (!t.width || !t.height) continue
            bars[css] = [Math.round(t.top), Math.round(t.bottom)]
            if (t.right > r.left && t.left < r.right && t.top < r.bottom - 1 && t.bottom > r.top + 1)
              clashes.push(css)
          }
          if (Math.abs(r.y + r.height / 2 - band.y - band.height / 2) > 1.1) clashes.push('Position')
          if (r.top < -0.5 || r.bottom > innerHeight + 0.5) clashes.push('Rand')
          return {
            line: [Math.round(r.top), Math.round(r.bottom)],
            font: parseFloat(getComputedStyle(find('.current')).fontSize),
            bars,
            clashes
          }
        })
        log.clearance.push({ w, h, style, cue, ...result })
        if (result.clashes.length || [333, 620].includes(w)) await capture(pop, style + '-' + cue + '-' + w)
      }
    }
  }
  await pop.close()
  const conflicts = log.clearance.filter((s) => s.clashes.length)
  eq(conflicts, [], 'Freie aktuelle Zeile bei kleiner und großer Schrift an beiden Rändern')
}

export async function offline({ ctx, p, act, dialog, eq, ok, capture, download, log }) {
  // Only the isolated browser context is offline. The test inherits no user profile.
  await ctx.setOffline(true)
  await p.reload()
  await deck(p, 'idle')
  log.online = await p.evaluate(() => navigator.onLine)
  const start = await reading(p)
  await p.evaluate(() => {
    window.open = () => null
  })
  await act(p, 'window', '.toolbar')
  await dialog(p, 'open-window')
  await seen(p, '#toast', 'blockiert')
  eq(ctx.pages().length, 1, 'Blockiertes Zusatzfenster erzeugt keine zweite Seite')
  eq((await reading(p)).text, start.text, 'Hauptanzeige bleibt erreichbar')
  await capture(p, 'Fenster-gesperrt')
  await act(p, 'window', '.toolbar')
  await dialog(p, 'focus')
  ok(await p.locator('.workspace.focus-shell').isVisible(), 'Offline-Alternative im Hauptfenster')
  await p.keyboard.press('Space')
  await deck(p, 'count')
  await p.keyboard.press('Space')
  await deck(p, 'paused')
  await p.keyboard.press('ArrowRight')
  eq((await reading(p)).time, 5, 'Tastatursteuerung ohne Netzwerk')
  await p.keyboard.press('Escape')
  ok(await p.locator('.toolbar').isVisible(), 'Tastatur führt von Nur Text zur Leiste zurück')
  await act(p, 'edit', '.chooser')
  const body = 'Nur hier.\n# Erste Marke\nDas Mikrofon bleibt frei.'
  await p.fill('#body', body)
  await seen(p, '#saved', 'Lokal gespeichert')
  await act(p, 'script')
  const text = await download(p, () => dialog(p, 'download'), 'txt', 'Ohne-Netz')
  eq(text.toString(), body, 'Lokaler Export bei abgeschaltetem Netzwerk')
  await p.reload()
  await p.waitForSelector('.workspace')
  await act(p, 'edit', '.chooser')
  eq(await p.inputValue('#body'), body, 'Bearbeitung nach Offline-Neustart')
}
