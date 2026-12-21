import { btn, deck, reading, seen, saved, sleepUI } from './driver.mjs'

const closeTo = (a, b, t = 0.0004) => Math.abs(a - b) < t
export async function play({ p, act, dialog, eq, ok, capture, log }) {
  const click = (k) => act(p, k)
  const tab = (k) => act(p, k, '.chooser')
  const prompt = (k) => dialog(p, k)
  const read = () => reading(p)
  const key = (k) => p.keyboard.press(k)
  const on = (s) => p.locator(s).isVisible()
  const set = async (name, k) => p.locator('#setting-' + name).selectOption(String(k))
  const slider = async (name, key) => p.locator('#setting-' + name).press(key)
  await capture(p, 'Start')
  const first = await read()
  eq(
    [first.rate, first.chapter, first.text.startsWith('Es gibt eine Stunde'), first.time],
    [130, 'Einstieg', true, 0],
    'Start mit vorlesbarem Skript'
  )
  eq(await p.locator('.pick').count(), 3, 'Drei eigene Texte')
  eq(
    await p.locator('.library a').getAttribute('href'),
    'https://github.com/GodModeAI2025/leselicht',
    'Projektlink'
  )
  eq(await p.locator('.library a').getAttribute('rel'), 'noopener noreferrer', 'Getrennte Navigation')
  await click('shelf')
  ok(!(await on('.library')), 'Bibliothek ausgeblendet')
  await click('shelf')
  ok(await on('.library'), 'Bibliothek wieder sichtbar')
  await click('play')
  await deck(p, 'count')
  await seen(p, '.countdown', '3')
  await click('play')
  await deck(p, 'paused')
  eq((await read()).time, 0, 'Vorlauf vor Beginn abbrechen')
  await click('surface')
  await deck(p, 'count')
  await deck(p, 'play', 5000)
  await sleepUI(p, 730)
  await click('surface')
  const paused = await read()
  ok(
    paused.state === 'paused' && paused.time > 0.45 && paused.time < 2.4,
    'Realer Vorlauf, Lesezeit und Klick auf den Text',
    paused
  )
  await sleepUI(p, 280)
  eq((await read()).time, paused.time, 'Leseposition steht still')
  await key('Space')
  await deck(p, 'play')
  await sleepUI(p, 230)
  await key('Space')
  await deck(p, 'paused')
  ok((await read()).time > paused.time, 'Leertaste setzt ohne neuen Vorlauf fort')
  await click('home')
  await deck(p, 'idle')
  for (const action of ['previous', 'home', 'back'])
    ok(await p.locator(btn(action)).isDisabled(), 'Am Anfang gesperrt · ' + action)
  await click('next')
  const second = await read()
  eq(second.chapter, 'An der Brücke', 'Nächste Marke')
  await click('ahead')
  ok(closeTo((await read()).time, second.time + 5), 'Fünf Sekunden vor')
  await click('back')
  ok(closeTo((await read()).time, second.time), 'Fünf Sekunden zurück')
  await click('previous')
  eq((await read()).time, 0, 'Vorherige Marke')
  await click('chapters')
  await p.locator('.jump').nth(2).click()
  eq((await read()).chapter, 'Das erste Licht', 'Sprung aus Abschnittsliste')
  const take = (await read()).time
  await click('chapters')
  await prompt('take')
  await click('ahead')
  await click('chapters')
  await prompt('return')
  ok(closeTo((await read()).time, take), 'Zur gemerkten Stelle zurück')
  await click('chapters')
  await prompt('forget-take')
  await click('chapters')
  eq(await p.locator(btn('return', '#sheet')).count(), 0, 'Merker entfernt')
  await key('Escape')
  await click('faster')
  eq((await read()).rate, 135, 'Schneller')
  eq((await read()).chapter, 'Das erste Licht', 'Tempo hält die Marke')
  await click('slower')
  ok(closeTo((await read()).time, take), 'Tempo zurück mit unveränderter Stelle')
  await click('total')
  ok((await read()).remaining.startsWith('−'), 'Restzeit')
  await click('total')
  eq((await read()).remaining, first.remaining, 'Gesamtdauer')
  await click('pace')
  await p.locator('#goal').fill('0:02')
  await prompt('set-goal')
  eq(
    await p.locator('#goal').getAttribute('aria-invalid'),
    'true',
    'Ziel kürzer als feste Pausen abgewiesen'
  )
  await p.locator('#goal').fill('1:43')
  await key('Enter')
  eq((await read()).rate, 121, '201 Wörter und 3 Sekunden Pausen auf 1:43')
  await capture(p, 'Sendezeit')
  await p.locator('#quick-wpm').press('Home')
  eq((await read()).rate, 40, 'Minimaltempo im Dialog')
  await p.locator('#sheet [data-key="130"]').click()
  await p.locator('#sheet .btn.wide').click()
  const track = p.locator('.seek')
  await track.press('Home')
  await track.press('ArrowRight')
  await track.press('PageUp')
  ok(closeTo((await read()).time, 6), 'Zeitleiste per Tasten in Sekunden')
  await track.press('End')
  await deck(p, 'end')
  eq((await read()).elapsed, first.remaining, 'Skriptende zeigt volle Dauer')
  await track.press('Home')
  await p.locator('.surface').focus()
  await key('PageDown')
  eq((await read()).chapter, 'An der Brücke', 'Presenter vor')
  await key('PageUp')
  eq((await read()).chapter, 'Einstieg', 'Presenter zurück')
  await key('ArrowDown')
  eq((await read()).line, 1, 'Zeile hinunter')
  await key('ArrowUp')
  eq((await read()).line, 0, 'Zeile hinauf')
  const r = await p.locator('.surface').boundingBox()
  const [x, y] = [r.x + r.width * 0.5, r.y + r.height * 0.66]
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y - 142, { steps: 10 })
  await p.mouse.up()
  const dragged = await read()
  ok(dragged.line >= 1 && dragged.state === 'paused', 'Ziehen verschiebt und pausiert', dragged)
  await p.mouse.wheel(0, 125)
  await p.waitForFunction((t) => +document.querySelector('.seek').value > t, dragged.time)
  ok((await read()).time > dragged.time, 'Mausrad bewegt den Text')
  await click('mirror')
  await p.waitForFunction(() =>
    getComputedStyle(document.querySelector('.scroll')).transform.startsWith('matrix(-1')
  )
  ok(
    await p.locator('.scroll').evaluate((n) => getComputedStyle(n).transform.startsWith('matrix(-1')),
    'Nur Text horizontal gespiegelt'
  )
  await key('m')
  await p.waitForFunction(() =>
    getComputedStyle(document.querySelector('.scroll')).transform.startsWith('matrix(1,')
  )
  eq(
    await p.locator('.scroll').evaluate((n) => getComputedStyle(n).transform),
    'matrix(1, 0, 0, 1, 0, 0)',
    'Tastenkürzel M'
  )
  const pos = (await read()).time
  await act(p, 'options', '#stage')
  ok(await on('#options'), 'Optionen öffnen')
  await capture(p, 'Optionen')
  await set('countdown', 0)
  await set('family', 'serif')
  await set('align', 'center')
  for (const n of ['bold', 'mirrorX', 'mirrorY', 'guide', 'dim', 'keep', 'showNotes', 'repeat']) {
    const toggle = p.locator('[data-setting="' + n + '"]')
    if (!(await toggle.count())) continue
    const value = await toggle.isChecked()
    await toggle.click()
    eq(await toggle.isChecked(), !value, 'Umschalten · ' + n)
  }
  for (const s of ['size', 'width', 'cue', 'leading']) await slider(s, 'ArrowRight')
  await p.locator('[data-action=palette][data-key=cream]').click()
  await sleepUI(p, 110)
  const actual = await p.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.reader-line.current'))
    const deck = document.querySelector('.deck')
    return [
      deck.dataset.palette,
      style.textAlign,
      style.fontFamily.includes('Georgia'),
      style.fontWeight,
      deck.classList.contains('guides'),
      deck.classList.contains('dim'),
      getComputedStyle(document.querySelector('.scroll')).transform,
      ...['size', 'width', 'cue', 'leading'].map((s) => +document.querySelector('#setting-' + s).value)
    ]
  })
  eq(
    actual,
    ['cream', 'center', true, '700', false, false, 'matrix(-1, 0, 0, -1, 0, 0)', 47, 79, 32, 136],
    'Schrift, Farben, Ausrichtung, Zeilen, Fokus, beide Spiegelachsen'
  )
  ok(closeTo((await read()).time, pos), 'Umbruch verändert die Uhr nicht')
  await click('close-options')
  await p.reload()
  await deck(p, 'paused')
  ok(closeTo((await read()).time, pos), 'Lesestelle nach Neuladen', { pos, time: (await read()).time })
  eq(await p.locator('.deck').getAttribute('data-palette'), 'cream', 'Optionen bleiben beim Neuladen')
  await act(p, 'options', '#stage')
  await click('reset-settings')
  await key('Escape')
  eq(await p.locator('.deck').getAttribute('data-palette'), 'cream', 'Abbruch ohne Änderung')
  await click('reset-settings')
  await prompt('reset-now')
  eq(await p.locator('.deck').getAttribute('data-palette'), 'night', 'Zurücksetzen')
  await click('close-options')
  await click('focus')
  ok(!(await on('.toolbar')) && !(await on('.library')), 'Nur Text blendet Arbeitsbereich aus')
  await key('f')
  ok(await on('.toolbar'), 'F bringt Bedienung zurück')
  if (await on('.full-btn')) {
    await click('full')
    await p.waitForSelector('.focus-shell')
    await sleepUI(p, 315)
    const native = await p.evaluate(
      () => !!(document.fullscreenElement || document.webkitFullscreenElement)
    )
    log.fullscreen = native ? 'nativ' : 'Fokusansicht'
    ok(!(await on('.toolbar')), 'Vollbild oder Fokus aktiv', log.fullscreen)
    if (native) {
      await key('v')
      await p.waitForFunction(() => !document.fullscreenElement && !document.webkitFullscreenElement)
    } else await key('Escape')
    await p.waitForSelector('.toolbar')
  }
  await tab('edit')
  await capture(p, 'Schreiben')
}
export async function timed({ p, act, ok, eq, capture }) {
  const start = () => act(p, 'play')
  await act(p, 'options', '#stage')
  await p.locator('#setting-countdown').selectOption('0')
  await p.locator('#setting-wpm').press('End')
  await act(p, 'close-options')
  await act(p, 'create', '.library')
  await p
    .locator('#body')
    .fill('Bereit.\n[Pause 1,5s]\n[Regie: Hände ruhig]\nJetzt.\n[Stopp]\nLetztes Wort.')
  await saved(p)
  await act(p, 'read', '.chooser')
  await start()
  await seen(p, '.light', 'Regiepause')
  const y = () => p.locator('.paper').evaluate((n) => getComputedStyle(n).transform)
  const firstY = await y()
  await sleepUI(p, 360)
  eq(await y(), firstY, 'Feste Regiepause ohne Bewegung')
  ok(await p.locator('.cue-msg').isVisible(), 'Pausenanzeige')
  await deck(p, 'stop', 4200)
  const snapshot = await reading(p)
  await capture(p, 'Stopp')
  ok(
    closeTo(snapshot.time, 1.875) && snapshot.text === 'Letztes Wort.',
    'Halt vor der richtigen Zeile',
    snapshot
  )
  await sleepUI(p, 230)
  eq((await reading(p)).time, snapshot.time, 'Manueller Halt bleibt stehen')
  await start()
  await deck(p, 'end')
  ok((await reading(p)).time === snapshot.total, 'Fortsetzen bis zum Ende')
  await act(p, 'edit', '.chooser')
  await p.locator('#body').fill('[Regie: Blick heben]\nDies ist eine kurze Übung.')
  await saved(p)
  await act(p, 'read', '.chooser')
  await act(p, 'options', '#stage')
  await p.locator('[data-setting=repeat]').check()
  await act(p, 'close-options')
  await start()
  await seen(p, '.cue-note', 'Blick heben')
  await p.waitForFunction(() => Number(document.querySelector('.seek').value) > 0.61)
  await p.waitForFunction(() => Number(document.querySelector('.seek').value) < 0.45)
  ok((await reading(p)).state === 'play', 'Wiederholung startet und behält Text')
  await p.locator('.surface').click()
  await deck(p, 'paused')
}

export async function many({ p, act, dialog, eq, ok, capture }) {
  const body = Array.from({ length: 247 }, (_, i) => 'Zeile ' + String(i + 1).padStart(3, '0') + '.').join(
    '\n'
  )
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  await p.fill('#title', 'Absätze und Sprungmarken')
  await p.fill('#body', body)
  await saved(p)
  await act(p, 'read', '.chooser')
  await act(p, 'chapters')
  const entries = p.locator('#jump-list .jump strong')
  const first = async () => entries.first().textContent()
  eq([await first(), await entries.count()], ['Zeile 001.', 25], 'Erste Seite der Absätze')
  await dialog(p, 'page-after')
  eq(await first(), 'Zeile 026.', 'Zur zweiten Seite')
  await dialog(p, 'page-before')
  eq(await first(), 'Zeile 001.', 'Rückkehr zur ersten Seite')
  const filter = p.locator('#jump-filter')
  await filter.fill('Fehlt bewusst')
  await filter.press('Enter')
  eq(
    [await entries.count(), await p.locator('#range-count').innerText()],
    [0, 'Keine Treffer'],
    'Leere Suche verändert die Position nicht'
  )
  await filter.fill('ZEILE 246.')
  eq([await first(), await entries.count()], ['Zeile 246.', 1], 'Absätze nach Nummer und Text suchen')
  await filter.press('Enter')
  await seen(p, '.reader-line.current', 'Zeile 246.')
  eq((await reading(p)).text, 'Zeile 246.', 'Absatz jenseits der ersten zweihundert an der Leselinie')
  await act(p, 'chapters')
  eq([await first(), await entries.count()], ['Zeile 226.', 22], 'Aktuelle Seite öffnet erneut')
  ok(
    await p.locator('#jump-pages [data-action=page-after]').isDisabled(),
    'Vor auf der letzten Seite gesperrt'
  )
  eq(
    await p.locator('.jump[aria-current=location] strong').textContent(),
    'Zeile 246.',
    'Aktiver Absatz hervorgehoben'
  )
  await capture(p, 'Absatz-246')
  await dialog(p, 'cancel')
  await act(p, 'edit', '.chooser')
  await p.fill(
    '#body',
    '# Einführung\nSatz eins.\n# Schluss\n' +
      'Viele Worte vor dem Treffer. '.repeat(5) +
      '**Fundstück** im letzten Absatz.'
  )
  await saved(p)
  await act(p, 'read', '.chooser')
  await act(p, 'chapters')
  eq(await first(), 'Einführung', 'Marken als Inhaltsverzeichnis')
  await filter.fill('Fundstück')
  ok(
    (await first()).includes('Fundstück im letzten Absatz.'),
    'Lange Zeile auch nach Markierungen durchsuchbar'
  )
  await filter.press('Enter')
  eq((await reading(p)).chapter, 'Schluss', 'Textsuche mit vorhandenen Marken')
}

export async function rehearse({ p, act, dialog, eq, ok, capture, log }) {
  const speed = async () => (await reading(p)).rate
  const initial = await speed()
  await act(p, 'pace')
  await dialog(p, 'measure')
  const passage = await p.locator('#trial-text').textContent()
  ok(
    passage.startsWith('Es gibt eine Stunde') && !passage.includes('Einstieg'),
    'Auszug mit Sprechtext aus dem gewählten Skript',
    passage
  )
  const words = passage.trim().split(/\s+/).length
  const enter = () => p.keyboard.press('Space')
  const el = p.locator('#trial-toggle')
  eq(await el.evaluate((n) => document.activeElement === n), true, 'Stoppuhr hat den Tastaturfokus')
  await enter()
  await seen(p, '#trial-toggle', 'Messung stoppen')
  await sleepUI(p, 225)
  await enter()
  await seen(p, '#trial-result', 'außerhalb')
  eq(
    [await p.locator('#trial-use').isVisible(), await speed()],
    [false, initial],
    'Versehentlicher Doppelklick verstellt das Tempo nicht'
  )
  await enter()
  await seen(p, '#trial-toggle', 'Messung stoppen')
  await capture(p, 'Messung')
  await p.waitForFunction(
    () => document.querySelector('#trial-time')?.innerText.startsWith('00:10'),
    null,
    { timeout: 14500 }
  )
  await enter()
  await seen(p, '#trial-result', 'Gemessenes Tempo')
  const raw = await p.locator('#trial-time').innerText()
  const seconds = Number(raw.split(':')[1].replace(',', '.'))
  const text = await p.locator('#trial-result').innerText()
  const wpm = Number(text.match(/(\d+) Wörter/)?.[1])
  ok(
    wpm >= Math.round((words * 60) / (seconds + 0.1)) && wpm <= Math.round((words * 60) / seconds),
    'Echte Laufzeit ergibt das angezeigte Tempo',
    { raw, words, wpm, text }
  )
  eq(await speed(), initial, 'Vorschlag erst nach Übernahme anwenden')
  await capture(p, 'Vorschlag')
  await dialog(p, 'trial-use')
  eq(await speed(), wpm, 'Neues Tempo in der Steuerleiste')
  await p.reload()
  await deck(p, 'idle')
  eq(await speed(), wpm, 'Gemessenes Tempo bleibt nach erneutem Start')
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  await p.setViewportSize({ width: 320, height: 590 })
  await act(p, 'options', '.mobile')
  await act(p, 'measure', '#options')
  ok((await p.locator('#trial-text').innerText()).startsWith('Wir sind vor'), 'Probetext bei leerem Skript')
  await capture(p, 'Messung-mobil')
  await dialog(p, 'trial-toggle')
  await p.keyboard.press('Escape')
  await act(p, 'read', '.mobile')
  eq(await speed(), wpm, 'Abbruch ohne Einstellungsänderung')
  eq(log.devices, [], 'Messung braucht kein Mikrofon')
}
