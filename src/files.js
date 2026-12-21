import { unzipSync } from 'fflate'
import { cleanTitle, displayTitle, fileName, MAX_BODY, MAX_SCRIPTS, normalized } from './model.js'

const readable = ['txt', 'md', 'markdown', 'docx']
export const accept = '.txt,.md,.markdown,.docx,.json'
const limit = 24 * 1024 * 1024
export function backup(docs, prefs) {
  return JSON.stringify(
    {
      format: 'Leselicht',
      version: 1,
      created: new Date().toISOString(),
      settings: prefs,
      scripts: docs.map(({ title, body, star, trash }) => ({ title, body, star, trash }))
    },
    null,
    2
  )
}
export function unpack(raw) {
  let data
  try {
    data = JSON.parse(normalized(raw))
  } catch {
    throw Error('Diese JSON-Datei ist beschädigt.')
  }
  if (
    data?.format !== 'Leselicht' ||
    data.version !== 1 ||
    !Array.isArray(data.scripts) ||
    !data.scripts.length ||
    data.scripts.length > MAX_SCRIPTS
  )
    throw Error('Die Datei ist keine passende Leselicht-Sicherung.')
  return data.scripts.map((d) => {
    if (
      !d ||
      typeof d.title !== 'string' ||
      d.title.length > 120 ||
      typeof d.body !== 'string' ||
      d.body.length > MAX_BODY ||
      d.body.includes('\x00') ||
      typeof d.star !== 'boolean' ||
      typeof d.trash !== 'boolean'
    )
      throw Error('Ein Skript in der Sicherung ist ungültig. Es wurde nichts übernommen.')
    return { title: d.title, body: d.body, star: d.star, trash: d.trash }
  })
}
function fromDocx(data) {
  let xml,
    found = false
  try {
    const path = 'word/document.xml'
    const files = unzipSync(data, {
      filter: (file) => {
        if (file.name !== path) return false
        if (found || !file.originalSize || file.originalSize > 4 * 1024 * 1024 || file.size > limit)
          throw Error()
        found = true
        return true
      }
    })
    if (!files[path]) throw Error()
    xml = new TextDecoder('utf-8', { fatal: true }).decode(files[path])
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error()
  } catch {
    throw Error(
      'Das Word-Dokument ist zu groß, geschützt oder unlesbar. Speichere den Text als UTF-8-Datei.'
    )
  }
  const tree = new DOMParser().parseFromString(xml, 'application/xml')
  if (
    tree.getElementsByTagNameNS('*', 'parsererror').length ||
    tree.documentElement.localName !== 'document'
  )
    throw Error('Das Word-Dokument ist beschädigt.')
  const body = tree.getElementsByTagNameNS('*', 'body')[0]
  if (!body) throw Error('Der Haupttext des Word-Dokuments fehlt.')
  const result = []
  for (const p of body.getElementsByTagNameNS('*', 'p')) {
    const text = []
    for (const node of p.getElementsByTagNameNS('*', '*')) {
      if (node.localName === 't') text.push(node.textContent)
      if (['br', 'cr'].includes(node.localName)) text.push('\n')
      if (node.localName === 'tab') text.push('\t')
    }
    const style = p.getElementsByTagNameNS('*', 'pStyle')[0]
    const head =
      style && /^(heading|überschrift|berschrift)\s*[1-6]$/i.test(style.getAttribute('w:val') || '')
    result.push((head ? '# ' : '') + text.join(''))
  }
  return result.join('\n')
}
export async function readFiles(files) {
  const result = []
  let prefs = null
  const batch = Array.from(files)
  if (!batch.length) throw Error('Wähle mindestens eine Datei.')
  if (batch.length > MAX_SCRIPTS || batch.reduce((a, f) => a + f.size, 0) > limit)
    throw Error('Wähle zusammen höchstens 24 MB und 300 Dateien.')
  for (const file of batch) {
    const ext = file.name.split('.').pop().toLowerCase()
    if (!readable.includes(ext) && ext !== 'json')
      throw Error('Öffne eine TXT-, Markdown- oder DOCX-Datei oder eine Leselicht-Sicherung.')
    const buf = new Uint8Array(await file.arrayBuffer())
    let body
    if (ext === 'docx') body = fromDocx(buf)
    else {
      try {
        body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf)
      } catch {
        throw Error('Die Textdatei braucht die Kodierung UTF-8.')
      }
      if (body.includes('\x00'))
        throw Error('Die Datei enthält Binärdaten. Speichere den Text als UTF-8-Datei.')
    }
    if (ext === 'json') {
      result.push(...unpack(body))
      if (batch.length === 1) prefs = JSON.parse(normalized(body)).settings
    } else {
      if (body.length > MAX_BODY) throw Error('Teile den Text in Skripte mit höchstens 300.000 Zeichen.')
      if (!body.trim()) throw Error('Die Datei enthält keinen lesbaren Text.')
      result.push({
        title: cleanTitle(file.name.slice(0, -ext.length - 1)) || 'Import',
        body,
        star: false,
        trash: false
      })
    }
  }
  if (result.length > MAX_SCRIPTS) throw Error('Öffne höchstens 300 Skripte auf einmal.')
  return { items: result, prefs }
}
export function download(name, content, type = 'text/plain') {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }))
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function textDownload(doc, extension = 'txt') {
  download(
    fileName(displayTitle(doc)) + '.' + extension,
    doc.body,
    extension === 'md' ? 'text/markdown' : 'text/plain'
  )
}
