import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import {
  settings,
  normalized,
  originalBreaks,
  parse,
  timecode,
  duration,
  advance,
  reanchor,
  timeline,
  offsetForChapter,
  targetRate,
  fileName,
  formatCount
} from '../src/model.js'
import { geometry, wrap } from '../src/lines.js'
import { readFiles, backup, unpack } from '../src/files.js'
import { levelDb } from '../src/transport.js'
import { examples } from '../src/examples.js'

const checkClose = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, 'Abweichung ' + a + ' und ' + b)
const demo =
  '# Erster Teil\r\nEins **zwei drei** vier.\r\n[Pause 1,5 s]\r\n[Regie: Atmen]\r\n# Zweiter Teil\r\nHallo du.\r\n[Stopp]\r\nEnde.'
const sample = parse(demo)
const tl = timeline(sample, 120)
test('Wortzahl, Betonung, Regie, Stopp und Vorlesedauer', () => {
  assert.deepEqual(
    sample.words.map((w) => w.value),
    ['Eins', 'zwei', 'drei', 'vier.', 'Hallo', 'du.', 'Ende.']
  )
  assert.deepEqual(
    sample.words.filter((w) => w.accent).map((w) => w.value),
    ['zwei', 'drei']
  )
  assert.deepEqual(
    tl.markers.map((m) => m.start),
    [0, 3.5]
  )
  assert.deepEqual(
    tl.hints.map((m) => [m.start, m.name]),
    [[3.5, 'Atmen']]
  )
  assert.equal(tl.segment(2).type, 'pause')
  assert.equal(tl.segment(3.5).type, 'speech')
  assert.equal(tl.marker(2).name, 'Erster Teil')
  assert.equal(duration(sample, 120), 5)
  assert.equal(tl.total, 5)
  assert.equal(formatCount(1, 'Wort', 'Wörter'), '1 Wort')
  assert.equal(timecode(3661.9), '1:01:01')
  assert.equal(timecode(59.3, true), '01:00')
  assert.equal(timecode(-1), '00:00')
})
test('Positionswechsel ab Schreibmarke und per Präsentationstaste', () => {
  assert.equal(tl.atOffset(sample.body.indexOf('drei')), 1)
  assert.equal(tl.atOffset(sample.body.indexOf('Atmen')), 3.5)
  assert.equal(tl.atOffset(sample.body.length), 5)
  assert.equal(offsetForChapter(tl, 0, 1), 3.5)
  assert.equal(offsetForChapter(tl, 3.5, -1), 0)
  assert.equal(offsetForChapter(tl, 4, -1), 3.5)
  assert.equal(offsetForChapter(tl, 4, 1), 5)
  const text = timeline(parse('Eins\nZwei\nDrei\nVier'), 60)
  assert.equal(offsetForChapter(text, 1, 1), 2)
  assert.equal(offsetForChapter(text, 3, -1), 2)
})
test('Stopps wirken auch bei übersprungenen Frames exakt einmal', () => {
  const stop = advance(tl, 4, 1.3)
  assert.deepEqual(stop, { time: 4.5, reason: 'stop' })
  assert.deepEqual(advance(tl, stop.time, 0.75), { time: 5, reason: 'end' })
  const t = timeline(parse('[Stopp]\nA\n[Stopp]\n[Stopp]\nB\n[Stopp]'), 60)
  const first = advance(t, 0, 2.4)
  assert.deepEqual(first, { time: 1, reason: 'stop' })
  assert.deepEqual(advance(t, first.time, 2.4), { time: 2, reason: 'end' })
})
test('Tempoänderung lässt Wörter und Teilpausen an Ort und Stelle', () => {
  for (const seed of [
    ...examples,
    { body: demo },
    { body: '[Pause 1.2s]\nAnfang.\n[Pause 2s]\n[Pause 4s]\nEnde.\n[Pause 3s]' }
  ]) {
    const t = timeline(parse(seed.body), 130)
    for (const wpm of [40, 111, 125, 133, 304, 320]) {
      const changed = timeline(t.source, wpm)
      const points = [
        ...t.parts.map((p) => p.start),
        ...Array.from({ length: 501 }, (_, n) => (t.total * n) / 500)
      ]
      for (const clock of points) {
        const anchored = changed.restore(t.anchor(clock))
        checkClose(changed.progress(anchored), t.progress(clock))
        checkClose(t.restore(changed.anchor(anchored)), clock)
      }
    }
  }
})
test('Einfügen und Löschen vor der gemerkten Passage', () => {
  const before = sample.body
  const after = 'Vorn\n' + before + ' Neu'
  const a = { n: before.indexOf('Hallo'), ratio: 0.3 }
  assert.equal(reanchor(a, before, 'Vorn\n' + before).n, a.n + 5)
  assert.equal(reanchor(a, before, before.slice(2)).n, a.n - 2)
  assert.equal(reanchor(a, before, before.replace('Hallo', 'Schön')).n, a.n)
  assert.equal(reanchor({ n: 0 }, before, after).n, 0)
})
test('Tippzeit und Sendezeit mit festen Pausen', () => {
  const s = parse('Wort '.repeat(240) + '\n[Pause 10s]\n[Stopp]')
  assert.equal(targetRate(s, '2:10'), 120)
  assert.equal(targetRate(s, '1:10'), 240)
  for (const value of ['2:60', '0:10', '1.2', '12:00', '0:34', '-1:42', ''])
    assert.throws(() => targetRate(s, value))
  assert.throws(() => targetRate(parse(''), '1:00'))
})
test('Sprachpegel bleibt endlich und ist unabhängig vom Vorzeichen', () => {
  assert.equal(levelDb(new Float32Array(512)), -100)
  assert.equal(levelDb([1, -1]), 0)
  checkClose(levelDb([0.05, -0.05]), -26.02059991)
})
test('Vorgaben und importierte Daten werden begrenzt', () => {
  const s = settings({
    wpm: 1,
    width: 140,
    leading: 84,
    mirrorX: true,
    mirrorY: 1,
    keep: 'ja',
    contrast: 'fremd',
    foo: 9,
    constructor: 'x',
    size: NaN,
    countdown: 10
  })
  assert.equal(s.wpm, 40)
  assert.equal(s.width, 100)
  assert.equal(s.leading, 108)
  assert.equal(s.mirrorX, true)
  assert.equal(s.mirrorY, false)
  assert.equal(s.keep, false)
  assert.equal(s.contrast, 'night')
  assert.equal(s.size, 46)
  assert.equal(s.countdown, 10)
  assert.ok(!Object.hasOwn(s, 'foo'))
  assert.ok(!Object.hasOwn(s, 'constructor'))
  assert.ok(!/[/\\:]/.test(fileName('../../Probe: 💡')))
  assert.equal(fileName('...'), 'Skript')
})
test('Umbruch hält längere Wörter und Grapheme vollständig im Text', () => {
  const s =
    '🎙️'.repeat(50) + ' Akzent ééééééééééé\nDonaudampfschifffahrtsgesellschaft\n[Pause 1s]\n**Ende**'
  const plan = timeline(parse(s), 110)
  const rows = wrap(plan, 9, (v) => Array.from(v).length)
  assert.equal(
    rows.flatMap((r) => r.content.map((t) => t.text)).join(''),
    plan.source.words.map((w) => w.value).join('')
  )
  assert.ok(rows.every((r) => !r.content[0].text.match(/^\p{Mark}/u) && r.pixels <= 9))
  assert.ok(rows.at(-1).content[0].accent)
})
test('Leselinie und Ziehen bleiben monoton und während Regiepausen ruhig', () => {
  for (const width of [5, 7, 9, 13, 18, 40, 80]) {
    const plan = geometry(
      wrap(tl, width, (x) => x.length),
      43
    )
    let y = 0
    for (let i = 0; i < 200; i++) {
      const t = (tl.total * i) / 199
      const next = plan.position(t)
      assert.ok(next >= y)
      y = next
      checkClose(plan.position(plan.clock(y)), y)
    }
    checkClose(plan.position(2), plan.position(3.48))
  }
})
test('UTF-8 und Zeilenenden einschließlich BOM über Textimport und Sicherung', async () => {
  for (const raw of [
    '\uFEFFZeile eins\r\nZwei 💡\r\n',
    'Ö\nA\rB\r\nC',
    'Bühnentext\rKunst',
    'Noch **eine** Frage?'
  ]) {
    const { items } = await readFiles([new File([raw], 'Titel.md')])
    assert.equal(items[0].title, 'Titel')
    assert.equal(items[0].body, raw)
    assert.equal(originalBreaks(raw, normalized(raw)), raw)
    assert.deepEqual(unpack(backup(items, settings())), items)
  }
  assert.equal(originalBreaks('B\r\nC', 'A\nB\nC'), 'A\r\nB\r\nC')
  assert.equal(originalBreaks('\uFEFFA\r\nB\rC\nD', 'A\nB\nneu\nC\nD'), '\uFEFFA\r\nB\rneu\r\nC\nD')
  assert.equal(originalBreaks('A\nB\r\nC\rD', 'A\nÄ\nC\nD'), 'A\nÄ\r\nC\rD')
})
test('Ungültige Eingaben werden als ganzer Stapel zurückgewiesen', async () => {
  const good = new File(['Gültig'], 'gut.txt')
  for (const bad of [
    new File([' '], 'leer.md'),
    new File(['# html'], 'falsch.html'),
    new File([new Uint8Array([0xff, 255, 255])], 'kaputt.txt'),
    new File(['ABC\0.def'], 'x.md'),
    new File(['X'.repeat(300001)], 'lang.txt'),
    new File(['{}'], 'kaputt.json'),
    new File(['PK'], 'leer.docx')
  ]) {
    await assert.rejects(readFiles([good, bad]))
  }
  assert.throws(() => unpack('{"format":"Leselicht","version":1,"scripts":[{"body":"X"}]}'))
})
test('Die einzelne HTML-Datei lädt keine externen Ressourcen und enthält die Lizenztexte', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const script = html.match(/<script>([\s\S]+?)<\/script>/)[1]
  const hash = createHash('sha256').update(script).digest('base64')
  assert.ok(html.includes("script-src 'sha256-" + hash + "'"))
  assert.ok(html.includes("connect-src 'none'"))
  assert.ok(html.includes("media-src 'none'"))
  assert.equal((html.match(/<script>/g) || []).length, 1)
  assert.doesNotMatch(
    html,
    /<script [^>]*src=|@import\s|<link [^>]*rel="stylesheet"|<video\b|<audio\b|<iframe\b/
  )
  assert.doesNotMatch(script, /MediaRecorder|getDisplayMedia|speechSynthesis|XMLHttpRequest/)
  assert.ok(html.includes('Lucide') && html.includes('fflate') && html.includes('Octicons'))
})
