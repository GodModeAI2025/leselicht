import { btn, deck, reading, seen, saved, sleepUI } from './driver.mjs'
import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'

const digest = (v) => createHash('sha256').update(v).digest('hex')
export async function longText({ p, act, dialog, eq, ok, log, download, capture }) {
  const phrase = 'Am Horizont beginnt ein Tag und wir öffnen die Türen.'
  const body = Array.from(
    { length: 2500 },
    (_, i) => (i % 500 ? '' : '# Teil ' + (Math.floor(i / 500) + 1) + '\n') + phrase
  ).join('\n')
  const values = { words: 25000, length: body.length }
  await act(p, 'create', '.library')
  await p.locator('#title:focus').waitFor()
  const start = performance.now()
  await p.locator('#title').fill('Reise in fünf Teilen')
  await p.fill('#body', body, { timeout: 35000 })
  await seen(p, '#word-stats', '25.000 Wörter', 8000)
  await saved(p)
  values.importMs = Math.round(performance.now() - start)
  await act(p, 'undo', '#editor')
  eq(await p.inputValue('#body'), '', 'Ganzen langen Textblock rückgängig machen')
  await act(p, 'redo', '#editor')
  await saved(p)
  eq(digest(await p.inputValue('#body')), digest(body), 'Ganzen Textblock wieder einsetzen')
  const now = performance.now()
  await act(p, 'read', '.chooser')
  await seen(p, '.chapter', 'Teil 1')
  values.readerMs = Math.round(performance.now() - now)
  ok((await reading(p)).total > 10800, 'Drei Stunden Leselauf über 25.000 Wörter', values)
  await p.locator('.surface').focus()
  await p.keyboard.press('End')
  await deck(p, 'end')
  eq((await reading(p)).chapter, 'Teil 5', 'Langes Skript bis zur letzten Marke')
  await p.keyboard.press('ArrowLeft')
  await deck(p, 'paused')
  const before = await reading(p)
  await p.setViewportSize({ width: 320, height: 680 })
  await sleepUI(p, 250)
  const current = await reading(p)
  ok(
    Math.abs(current.time - before.time) < 0.001 && current.text.length > 0,
    'Reflow an einer späten Stelle bleibt stabil',
    current.time
  )
  const lines = await p.locator('.reader-line').count()
  ok(lines < 80, 'Nur Zeilen in Fensternähe im Layout', lines)
  await capture(p, 'Langtext')
  await p.setViewportSize({ width: 1280, height: 800 })
  await sleepUI(p, 220)
  await p.reload()
  await deck(p, 'paused', 10000)
  ok(
    Math.abs(before.time - (await reading(p)).time) < 0.01,
    'Stelle nach Neuladen und Umbruch wiederhergestellt'
  )
  await act(p, 'play')
  await deck(p, 'play')
  const observation = await p.evaluate(async () => {
    const counts = [],
      line = document.querySelector('.paper'),
      clock = performance.now()
    let previous = '',
      distinct = 0
    while (performance.now() - clock < 950) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const t = line.style.transform
      if (t !== previous) {
        distinct++
        previous = t
      }
      counts.push(performance.now())
    }
    return {
      frames: counts.length,
      changes: distinct,
      longest: Math.round(Math.max(...counts.slice(1).map((x, i) => x - counts[i])))
    }
  })
  await act(p, 'play')
  await deck(p, 'paused')
  ok(observation.changes >= 3, 'Textposition bewegt sich im langen Manuskript', observation)
  log.timings = { ...values, ...observation }
  await act(p, 'script')
  const actual = await download(p, () => dialog(p, 'download'), 'txt', 'Langtext')
  eq(digest(actual), digest(Buffer.from(body)), 'Langer Text bytegenau erhalten')
  await act(p, 'edit', '.chooser')
  const payload =
    'Überlänge <img src=x onerror="document.body.innerText=42">.\n' +
    'Gespräch🎙️'.repeat(90) +
    '\nBis zum Ende.'
  await p.fill('#body', payload)
  await saved(p)
  await act(p, 'read', '.chooser')
  if (await p.locator(btn('home')).isEnabled()) await act(p, 'home')
  const safe = await p.evaluate(() => [
    document.querySelectorAll('.typeboard img').length,
    document.querySelector('.speechtext').textContent
  ])
  eq(safe, [0, payload.replaceAll('\n', '\n\n')], 'Text bleibt Text, auch bei HTML-Zeichen')
  const breaking = await p
    .locator('.reader-line')
    .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).length)
  eq(breaking, 0, 'Lange Wörter überlappen keine Nachbarfläche')
  await p.locator('.surface').focus()
  await p.keyboard.press('End')
  const last = await p.locator('.reader-line.current').innerText()
  eq(last, 'Bis zum Ende.', 'Letzte Zeile nach langem Wort lesbar')
}
export async function bounds({ p, act, dialog, ok, eq, log, download, capture }) {
  const fill = (n) => 'Zeile Zahl für Zahl.\n'.repeat(Math.ceil(n / 21)).slice(0, n)
  const limit = 300000
  const text = fill(limit - 3) + 'Ziel'.slice(0, 3)
  eq(text.length, limit, 'Prüflänge 300.000')
  await act(p, 'import', '.library')
  await p.setInputFiles('#input-file', {
    name: 'Am Rand.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(text)
  })
  await seen(p, '#sheet-title', 'Dateien öffnen')
  await dialog(p, 'import-now')
  await seen(p, '#current-title', 'Am Rand', 9000)
  await act(p, 'edit', '.chooser')
  await p.locator('#body').evaluate((n) => n.setSelectionRange(n.value.length, n.value.length))
  await p.locator('#body').press('X')
  eq(digest(await p.inputValue('#body')), digest(text), 'Grenze verhindert stille Erweiterung')
  await act(p, 'script')
  const data = await download(p, () => dialog(p, 'markdown'), 'md', 'Grenze')
  eq(digest(data), digest(text), 'Maximalgröße verlustfrei')
  await act(p, 'import', '.library')
  await p.setInputFiles('#input-file', {
    name: 'Darüber.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(text + 'X')
  })
  await seen(p, '#sheet-title', 'Öffnen nicht möglich')
  ok(
    (await p.locator('#sheet').textContent()).includes('300.000'),
    'Überlange Datei mit klarer Begründung abgelehnt'
  )
  await p.keyboard.press('Escape')
  eq(await p.locator('.pick').count(), 4, 'Zu große Datei nicht abgeschnitten abgelegt')
  await act(p, 'create', '.library')
  await p.waitForSelector('#title:focus')
  await p.fill('#title', 'Fassungsfolge')
  for (let n = 1; n <= 14; n++) {
    await p.fill('#body', 'Stand ' + String(n).padStart(2, '0') + '.')
    await p.keyboard.press('Control+s')
    await saved(p)
    await p.waitForFunction(
      async (n) =>
        await new Promise((yes) => {
          const req = indexedDB.open('leselicht-1')
          req.onsuccess = () => {
            const db = req.result
            const get = db.transaction('history').objectStore('history').getAll()
            get.onsuccess = () => {
              db.close()
              yes(get.result.some((e) => e.body === 'Stand ' + String(n).padStart(2, '0') + '.'))
            }
          }
        }),
      n
    )
  }
  await act(p, 'history', '#editor')
  await p.locator('#sheet [data-action=version]').first().waitFor()
  const v = await p.locator('#sheet [data-action=version]').allTextContents()
  ok(
    v.length === 12 && v.at(-1).includes('Stand 03.') && v[0].includes('Stand 14.'),
    'Exakt die zwölf letzten Stände',
    v.length
  )
  await p.keyboard.press('Escape')
  const batch = Array.from({ length: 295 }, (_, i) => ({
    title: 'Notiz ' + i,
    body: 'Kurztext Nr. ' + i,
    star: false,
    trash: false
  }))
  await p.setInputFiles('#input-file', {
    name: 'An die Grenze.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, format: 'Leselicht', scripts: batch }))
  })
  await dialog(p, 'import-now')
  await p.waitForFunction(() => document.querySelectorAll('.pick').length === 300, null, { timeout: 10000 })
  await act(p, 'create', '.library')
  await seen(p, '#toast', '300 Skripte')
  eq(await p.locator('.pick').count(), 300, 'Bibliotheksgrenze ohne Teilspeicherung')
  await capture(p, 'Grenze')
}
