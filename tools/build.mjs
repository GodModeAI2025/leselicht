import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import * as icons from '../node_modules/lucide/dist/esm/lucide.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const load = async (path) => readFile(root + path, 'utf8')
const digest = (s, encoding = 'hex') => createHash('sha256').update(s).digest(encoding)
const escape = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const libs = [
  ['lucide', 'Lucide', 'ISC und MIT', 'https://github.com/lucide-icons/lucide'],
  ['@primer/octicons', 'Octicons · GitHub-Zeichen', 'MIT', 'https://github.com/primer/octicons'],
  ['fflate', 'fflate · DOCX-Import', 'MIT', 'https://github.com/101arrowz/fflate'],
  [
    'legal/Peilin-Wu.txt',
    'Apple Design Skill · Gestaltungshilfe',
    'MIT',
    'https://github.com/dickwu/apple-design-skill/tree/eb3fb3a0dccdd957c53a48a28c258cd9163d942b'
  ],
  [
    'legal/Emil-Kowalski.txt',
    'Apple Design · Gestaltungshilfe',
    'MIT',
    'https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills/apple-design'
  ]
]
let legal = '',
  notices =
    '# Quellen und Lizenzen\n\nLeselicht ist ein eigenständiges HTML-Projekt. Die ersten drei Komponenten sind Teil der Datei. Die zwei Designleitfäden dienten als Referenz für Typografie, Anordnung und Bedienung. Die Mustertexte und das Leselicht-Zeichen sind eigene Entwürfe. Der [Vergleich von Descript](https://www.descript.com/blog/article/best-teleprompter-tools) diente der Auswahl der Funktionen.\n'
for (const [pkg, name, license, url] of libs) {
  const dev = pkg.startsWith('legal/')
  const version = dev ? '' : ' ' + JSON.parse(await load('node_modules/' + pkg + '/package.json')).version
  const text = (await load(dev ? pkg : 'node_modules/' + pkg + '/LICENSE')).replace(/\r\n/g, '\n').trimEnd()
  const heading = name + version + ' · ' + license
  notices += '\n## [' + name + version + '](' + url + ') · ' + license + '\n\n~~~text\n' + text + '\n~~~\n'
  legal +=
    '<details><summary>' +
    escape(heading) +
    '</summary><a target="_blank" rel="noopener noreferrer" href="' +
    url +
    '">Quelle öffnen</a><pre>' +
    escape(text) +
    '</pre></details>'
}
const library = {}
const names = (await load('src/icons.txt')).trim().split(/\s+/)
for (const name of names) {
  const icon = icons[name.replace(/(^|-)(\w)/g, (_, s, l) => l.toUpperCase())]
  if (!Array.isArray(icon)) throw Error('Fehlendes Symbol ' + name)
  library[name] = icon
    .map(
      ([tag, props]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(props)
          .map(([k, v]) => k + '="' + escape(String(v)) + '"')
          .join(' ') +
        '/>'
    )
    .join('')
}
library.github = JSON.parse(await load('node_modules/@primer/octicons/build/data.json'))[
  'mark-github'
].heights[16].path
const logo = 'data:image/svg+xml;base64,' + Buffer.from(await load('src/logo.svg')).toString('base64')
const config = {
  absWorkingDir: root,
  write: false,
  logLevel: 'error',
  bundle: true,
  platform: 'browser',
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  target: 'es2022'
}
const app = await build({
  ...config,
  entryPoints: ['src/app.js'],
  define: { __ICONS__: JSON.stringify(library), __LOGO_URL__: JSON.stringify(logo) },
  metafile: true
})
const css = await build({ ...config, entryPoints: ['src/style.css'] })
for (const file of Object.keys(app.metafile.inputs))
  if (file !== '<define:__ICONS__>' && !file.startsWith('src/') && !file.startsWith('node_modules/fflate/'))
    throw Error('Quelle prüfen ' + file)
const script = app.outputFiles[0].text.trim()
if (/<\/script|[\x00-\x08\x0b-\x1f\x7f]/i.test(script)) throw Error('Skript enthält ungeeignete Zeichen.')
const replacements = {
  LOGO: logo,
  HASH: 'sha256-' + digest(script, 'base64'),
  SCRIPT: script,
  STYLE: css.outputFiles[0].text.trim(),
  LEGAL: legal
}
const html = (await load('src/shell.html')).replace(
  /__(SCRIPT|STYLE|HASH|LOGO|LEGAL)__/g,
  (_, k) => replacements[k]
)
const verify = process.argv.includes('--check')
for (const [path, data] of [
  ['index.html', html],
  ['THIRD_PARTY_NOTICES.md', notices]
]) {
  if (verify) {
    if ((await load(path)) !== data) throw Error('Bitte neu bauen · ' + path)
  } else await writeFile(root + path, data)
}
console.log(verify ? 'Bestätigt' : 'Erstellt', Buffer.byteLength(html), 'Bytes · SHA-256', digest(html))
