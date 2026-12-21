import { btn, reading, seen, saved } from './driver.mjs'
import { zipSync, strToU8 } from 'fflate'
const editText = async (p, value) => {
  await p.fill('#body', value)
  await saved(p)
}
const title = 'Lichtprobe „Tag & Nacht“'
const content = 'Guten Morgen.\nEin leiser Auftakt.\nNoch eine Zeile.'
const last = 'Gruß an die Nacht.'
export async function library({ p, act, dialog, eq, ok, capture, download }) {
  const click = (k) => act(p, k)
  const choose = (k) => act(p, k, '.chooser')
  const prompt = (k) => dialog(p, k)
  const area = p.locator('#body')
  const shown = () => area.inputValue()
  const select = async (lo, hi = lo) => {
    await area.focus()
    await area.evaluate((t, [a, b]) => t.setSelectionRange(a, b), [lo, hi])
  }
  const list = () => p.locator('.pick')
  const get = (k, s) => p.locator(btn(k, s))
  const edit = async (k) => act(p, k, '#editor')
  const cancel = async () => p.keyboard.press('Escape')
  const currentTitle = () => p.locator('#current-title').textContent()
  const menu = async (k) => {
    await click('script')
    await prompt(k)
  }
  await act(p, 'create', '.library')
  await p.waitForSelector('#title:focus')
  eq(await p.evaluate(() => document.activeElement?.id), 'title', 'Direkt nach Anlage Titel aktiv')
  eq(await list().count(), 4, 'Neuer Bibliothekseintrag')
  await p.fill('#title', title)
  await p.keyboard.press('Enter')
  eq(await p.evaluate(() => document.activeElement?.id), 'body', 'Enter wechselt zum Sprechtext')
  await editText(p, content)
  await select(0)
  await edit('mark')
  await prompt('insert')
  ok(await p.locator('#sheet-error').isVisible(), 'Leere Marke abgewiesen')
  await p.fill('#command', 'Eröffnung')
  await p.keyboard.press('Enter')
  eq(await shown(), '# Eröffnung\n' + content, 'Marke als eigene Zeile')
  await select((await shown()).indexOf('Ein leiser'))
  await edit('break')
  await p.fill('#length', '0')
  await prompt('insert')
  ok(await p.locator('#sheet-error').isVisible(), 'Unzulässige Pausendauer verworfen')
  await p.fill('#length', '1.5')
  await prompt('insert')
  ok((await shown()).includes('\n[Pause 1.5s]\nEin leiser'), 'Anderthalb Sekunden Pause direkt am Cursor')
  await select((await shown()).indexOf('Ein leiser'))
  await edit('note')
  await p.fill('#command', 'Lächeln')
  await prompt('insert')
  ok((await shown()).includes('[Regie: Lächeln]\nEin leiser'), 'Regiehinweis mit Umlaut')
  const initialNote = await shown()
  await edit('undo')
  ok(!(await shown()).includes('Lächeln'), 'Regieeintrag rückgängig')
  await edit('redo')
  eq(await shown(), initialNote, 'Regieeintrag wiederhergestellt')
  await select((await shown()).indexOf('Noch eine'))
  await edit('stop')
  ok((await shown()).includes('Auftakt.\n[Stopp]\nNoch'), 'Stopp genau vor der letzten Zeile')
  const start = (await shown()).indexOf('leiser')
  await select(start, start + 6)
  await edit('bold')
  ok((await shown()).includes('Ein **leiser** Auftakt.'), 'Auswahl hervorheben')
  await p.keyboard.press('Control+b')
  ok((await shown()).includes('Ein leiser Auftakt.'), 'Betonung an der Markierung wieder entfernen')
  await p.keyboard.press('Control+b')
  const exact =
    '# Eröffnung\nGuten Morgen.\n[Pause 1.5s]\n[Regie: Lächeln]\nEin **leiser** Auftakt.\n[Stopp]\nNoch eine Zeile.'
  eq(await shown(), exact, 'Editorzeichen im vollständigen Text')
  await saved(p)
  await p.keyboard.press('Control+z')
  ok((await shown()).includes('Ein leiser Auftakt.'), 'Rückgängig per Tastatur')
  await p.keyboard.press('Control+Shift+z')
  eq(await shown(), exact, 'Wiederholen per Tastatur')
  await edit('syntax')
  ok((await p.locator('#sheet').textContent()).includes('Regie:'), 'Schreibweisen im Dialog')
  await cancel()
  await select(exact.indexOf('Noch'))
  await edit('here')
  const r = await reading(p)
  ok(
    r.text.startsWith('Noch eine') && Math.abs(r.time - (1.5 + (5 * 60) / 130)) < 0.001,
    'Ab hier liest an der Auswahl',
    r
  )
  await choose('edit')
  await select(exact.indexOf('Guten'))
  await p.keyboard.press('Control+Enter')
  eq((await reading(p)).time, 0, 'Strg+Enter liest ab Cursor')
  await menu('star')
  await saved(p)
  await act(p, 'favourites', '.library')
  eq(await list().count(), 1, 'Favoriten filtern')
  eq(await list().locator('strong').textContent(), title, 'Richtiger Favorit')
  await menu('star')
  await saved(p)
  eq(await list().count(), 0, 'Markierung entfernt')
  await act(p, 'favourites', '.library')
  await p.locator('#find').fill('leiser auftakt')
  eq(await list().count(), 1, 'Wortfolge über eine Betonung hinweg gefunden')
  await p.locator('#find').fill('gie: läCHEln')
  eq(await list().count(), 1, 'Volltextsuche über Regiehinweise')
  await p.locator('#find').fill('')
  const txt = await download(p, () => menu('download'), 'txt', 'Skript')
  const md = await download(p, () => menu('markdown'), 'md', 'Regie')
  eq(txt.toString(), exact, 'TXT entspricht Editor')
  eq(md.toString(), exact, 'Markdown entspricht Editor')
  await menu('duplicate')
  await p.waitForSelector('#body:focus')
  await seen(p, '#current-title', 'Kopie')
  ok((await currentTitle()).includes('Kopie') && (await shown()) === exact, 'Duplikat inhaltlich identisch')
  await menu('rename')
  await p.fill('#title', 'Zweiter Versuch')
  await p.keyboard.press('Enter')
  await editText(p, 'Zweite Version')
  await edit('history')
  await prompt('save-version')
  await seen(p, '#sheet', 'Zweite Version')
  ok((await p.locator('#sheet').textContent()).includes('Zweite Version'), 'Manuelle Fassung im Verlauf')
  await cancel()
  await editText(p, last)
  await p.keyboard.press('Control+s')
  await seen(p, '#toast', 'Fassung gesichert')
  await edit('history')
  await capture(p, 'Fassungen')
  const versions = get('version', '#sheet')
  await versions.filter({ hasText: 'Zweite Version' }).first().click()
  eq(await p.locator('.preview').textContent(), 'Zweite Version', 'Gezielte Vorschau')
  await prompt('restore')
  await cancel()
  eq(await shown(), last, 'Wiederherstellung abgebrochen')
  await edit('history')
  await versions.filter({ hasText: 'Zweite Version' }).first().click()
  await prompt('restore')
  await prompt('load-version')
  await seen(p, '#body', 'Zweite Version')
  eq(await shown(), 'Zweite Version', 'Alten Stand übernommen')
  await menu('history')
  await p.waitForSelector('#sheet [data-action=version]')
  await versions.filter({ hasText: last }).first().click()
  await prompt('copy-version')
  await seen(p, '#body', last)
  ok(
    (await currentTitle()).includes('Kopie') && (await shown()) === last,
    'Verdrängten Stand als Kopie geöffnet'
  )
  const count = await list().count()
  await menu('delete')
  await cancel()
  eq(await list().count(), count, 'Löschvorgang abgebrochen')
  await menu('delete')
  await prompt('trash-now')
  await seen(p, '.library-foot', 'Papierkorb (1)')
  eq(await list().count(), count - 1, 'Ab in den Papierkorb')
  await click('trash')
  await prompt('removed')
  eq(await p.locator('.preview').textContent(), last, 'Gelöschtes Skript kontrolliert')
  await prompt('undelete')
  await seen(p, '#current-title', 'Kopie')
  eq(await list().count(), count, 'Wiederherstellung')
  await menu('delete')
  await prompt('trash-now')
  await seen(p, '.library-foot', 'Papierkorb (1)')
  await click('trash')
  await prompt('removed')
  await prompt('purge')
  await cancel()
  await click('trash')
  eq(await get('removed', '#sheet').count(), 1, 'Endgültiges Löschen abgebrochen')
  await prompt('removed')
  await prompt('purge')
  await prompt('permanent')
  await seen(p, '#sheet', 'Papierkorb ist leer')
  await cancel()
  await p.reload()
  await p.waitForSelector('.workspace')
  eq(await list().count(), count - 1, 'Endgültig gelöscht, übrige Skripte vorhanden')
  await list().filter({ hasText: title }).click()
  await choose('edit')
  eq(await shown(), exact, 'Original nach Kopien, Umbenennung und Löschung unverändert')
  await act(p, 'help', '.library')
  ok((await p.locator('.shortcuts').count()) > 0, 'Hilfe mit Tastenkürzeln')
  await prompt('check')
  eq(await p.locator('.status-row').count(), 6, 'Sechs lokale Browserprüfungen')
  await prompt('privacy')
  eq(await p.locator('details').count(), 5, 'Fünf Lizenztexte eingebettet')
  for (const el of await p.locator('details').all()) {
    await el.locator('summary').click()
    ok(
      (await el.locator('pre').textContent()).length > 520 && (await el.locator('pre').isVisible()),
      'Lizenztext vollständig ausklappbar',
      await el.locator('summary').innerText()
    )
  }
  await cancel()
}

function wordFile() {
  const enc = strToU8
  const xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Im Studio</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>Ein &amp; zwei.</w:t><w:br/><w:t>Öffnen</w:t><w:tab/><w:t>hier.</w:t></w:r></w:p>' +
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Probe.</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'
  return Buffer.from(
    zipSync({
      '[Content_Types].xml': enc(
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
      ),
      '_rels/.rels': enc(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rel1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
      ),
      'word/document.xml': enc(xml),
      'word/header1.xml': enc('<w:t>Außen</w:t>'),
      'word/media/sample.bin': new Uint8Array(2054)
    })
  )
}
export async function files({ p, act, dialog, eq, ok, download, capture }) {
  const choose = async (files, key = 'import') => {
    const [prompt] = await Promise.all([p.waitForEvent('filechooser'), act(p, key, '.library')])
    await prompt.setFiles(files)
    await p.waitForSelector('#sheet[open]')
  }
  const accept = async () => {
    await dialog(p, 'import-now')
    await p.locator('#sheet').waitFor({ state: 'hidden' })
  }
  const raw = '\uFEFF# Licht & Luft\r\nEin Text für große Ohren 💡.\r\nDie **Öffnung**.\r\n'
  const text = { name: 'Zuhören.txt', mimeType: 'text/plain', buffer: Buffer.from(raw) }
  const word = {
    name: 'Testablauf.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: wordFile()
  }
  const md = {
    name: 'Marken.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Lagerfeuer\n\nEine Geschichte\n# Teil Zwei\nSchluss.')
  }
  const bad = { name: 'Falsch.json', mimeType: 'application/json', buffer: Buffer.from('{"version":42}') }
  const count = () => p.locator('.pick').count()
  const menu = async (k) => {
    await act(p, 'script')
    await dialog(p, k)
  }
  const before = await count()
  await choose([text, md, word])
  eq(await p.locator('.import-list li').count(), 3, 'Gemischter Dateistapel')
  await p.keyboard.press('Escape')
  eq(await count(), before, 'Abbruch legt keine Skripte an')
  await choose([text, bad])
  await seen(p, '#sheet', 'keine passende')
  eq(await count(), before, 'Eine defekte Datei verhindert Teilimport')
  const [retry] = await Promise.all([p.waitForEvent('filechooser'), dialog(p, 'import')])
  await retry.setFiles([text, word, md])
  await seen(p, '#sheet', '3 Skripte')
  await accept()
  eq(await count(), before + 3, 'Gesamter Stapel eingelesen')
  eq((await reading(p)).chapter, 'Licht & Luft', 'TXT-Marke dekodiert')
  const utf = await download(p, () => menu('download'), 'txt', 'Text-vorher')
  eq(utf.toString(), raw, 'BOM und CRLF vollständig erhalten')
  await act(p, 'edit', '.chooser')
  await p.fill('#title', 'Neuer Titel')
  await saved(p)
  await p.reload()
  await p.waitForSelector('.reader-line')
  const raw2 = await download(p, () => menu('download'), 'txt', 'Text-umbenannt')
  eq(raw2.toString(), raw, 'Zeilenenden nach Umbenennen und Neustart erhalten')
  await act(p, 'edit', '.chooser')
  await p.locator('#body').press('Control+End')
  await p.locator('#body').evaluate((n) => n.setSelectionRange(n.value.length, n.value.length))
  await p.keyboard.insertText('Weiter.\nDritte.')
  await saved(p)
  const newText = await download(p, () => menu('download'), 'txt', 'Text-ergaenzt')
  eq(newText.toString(), raw + 'Weiter.\r\nDritte.', 'Textänderung in derselben Kodierung')
  await p.locator('.pick').filter({ hasText: 'Testablauf' }).click()
  await seen(p, '#current-title', 'Testablauf')
  await act(p, 'edit', '.chooser')
  eq(
    await p.inputValue('#body'),
    '# Im Studio\nEin & zwei.\nÖffnen\thier.\nProbe.',
    'DOCX mit Überschrift, Umbruch, Tab und Tabelle'
  )
  await act(p, 'read', '.chooser')
  eq((await reading(p)).chapter, 'Im Studio', 'Word-Überschrift ergibt Sprungmarke')
  await menu('star')
  await saved(p)
  await p.locator('.pick').filter({ hasText: 'Marken' }).click()
  await seen(p, '#current-title', 'Marken')
  await menu('delete')
  await dialog(p, 'trash-now')
  await seen(p, '.library-foot', 'Papierkorb (1)')
  await act(p, 'faster')
  await act(p, 'backup', '.library')
  const bytes = await download(p, () => dialog(p, 'download-all'), 'json', 'Sicherung')
  const backup = JSON.parse(bytes.toString())
  eq(
    [
      backup.scripts.length,
      backup.scripts.filter((d) => d.star).length,
      backup.scripts.filter((d) => d.trash).length,
      backup.settings.wpm
    ],
    [before + 3, 1, 1, 135],
    'Sicherung enthält Papierkorb, Favoriten und Einstellwerte'
  )
  eq(
    backup.scripts.find((d) => d.title === 'Neuer Titel').body,
    newText.toString(),
    'Text und JSON enthalten dieselben UTF-8-Daten'
  )
  await act(p, 'slower')
  await choose([{ name: 'Probe.json', mimeType: 'application/json', buffer: bytes }])
  ok(!(await p.isChecked('#import-settings')), 'Fremde Optionen werden nur auf Wunsch übernommen')
  await p.locator('#import-settings').check()
  await capture(p, 'Sicherung')
  await accept()
  await p.reload()
  await p.waitForSelector('.reader-line')
  eq(
    [await count(), (await reading(p)).rate],
    [(before + 2) * 2, 135],
    'Import legt unabhängige Kopien an und übernimmt Einstellungen'
  )
  await act(p, 'backup', '.library')
  const again = JSON.parse(
    (await download(p, () => dialog(p, 'download-all'), 'json', 'Sicherung-wiederholt')).toString()
  )
  for (const row of backup.scripts)
    eq(
      again.scripts.filter(
        (d) => d.body === row.body && d.title === row.title && d.trash === row.trash && d.star === row.star
      ).length,
      2,
      'Je zwei identische Skripte · ' + row.title
    )
  const singleBefore = await count()
  const transfer = await p.evaluateHandle(() => {
    const t = new DataTransfer()
    t.items.add(new File(['Ein Tropfen fällt.'], 'Regen.md', { type: 'text/markdown' }))
    return t
  })
  await p.dispatchEvent('#stage', 'dragover', { dataTransfer: transfer })
  ok(await p.locator('#drop').isVisible(), 'Ziel bei Dateidrop eingeblendet')
  await p.dispatchEvent('#stage', 'drop', { dataTransfer: transfer })
  await transfer.dispose()
  await accept()
  eq(await count(), singleBefore + 1, 'Datei per simulierter Ablage hinzugefügt')
  eq((await reading(p)).text, 'Ein Tropfen fällt.', 'Abgelegte Datei direkt lesbar')
}
