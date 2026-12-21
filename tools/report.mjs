// Read one combined npm run qa folder, or one output folder per engine.
// Keep the browser logs separate from the public-facing project sources.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const bytes = await readFile(new URL('../index.html', import.meta.url))
const sha256 = hash(bytes)
const totals = {
  profiles: 0,
  checks: 0,
  layout: 0,
  areas: 0,
  targets: 0,
  edges: 0,
  contrasts: 0,
  axe: 0,
  externalRequests: 0,
  videoRequests: 0
}
const engines = {}
const seen = new Set()
const directories = process.argv.slice(2)
for (const dir of directories.length ? directories : ['artifacts']) {
  const summary = JSON.parse(await readFile(join(dir, 'summary.json'), 'utf8'))
  assert.equal(summary.sha256, sha256)
  assert.equal(hash(await readFile(join(dir, 'Leselicht.html'))), sha256)
  for (const entry of summary.results) {
    const suffix = entry.source === 'Datei' ? 'file' : 'http'
    const id = [entry.engine, entry.name, suffix].join('-')
    assert(!seen.has(id), 'Doppelter Lauf ' + id)
    seen.add(id)
    const raw = await readFile(join(dir, id, 'result.json'))
    const run = JSON.parse(raw)
    for (const field of ['engine', 'name', 'version', 'source', 'passed'])
      assert.equal(entry[field], run[field])
    assert.equal(run.sha256, sha256)
    assert.equal(run.passed, true, id)
    assert.equal(run.errors.length, 0, id)
    assert(run.results.every((r) => r.ok) && run.results.length === entry.checks && entry.checks > 0, id)
    totals.profiles++
    totals.checks += entry.checks
    totals.externalRequests += run.external.length
    totals.videoRequests += run.devices.filter((d) => d.video !== false).length
    totals.layout += run.metrics?.length || 0
    totals.areas += run.areas?.length || 0
    totals.targets += run.areas?.reduce((s, a) => s + a.details.length, 0) || 0
    totals.edges += run.clearance?.length || 0
    totals.contrasts += run.colors?.reduce((s, c) => s + c.colors.length, 0) || 0
    totals.axe += run.axe?.length || 0
    const browser = (engines[entry.engine] ??= { version: entry.version, checks: 0, profiles: [] })
    assert.equal(browser.version, entry.version)
    browser.checks += entry.checks
    if (run.name === 'offline') browser.navigatorOffline = run.online === false
    if (run.fullscreen) browser.fullscreen = run.fullscreen
    if (run.colors)
      browser.minContrast = Math.min(...run.colors.flatMap((c) => c.colors.map((t) => t.ratio)))
    if (run.axe)
      browser.accessibility = {
        version: run.axe[0].version,
        violations: run.axe.reduce((s, x) => s + x.violations.length, 0),
        manual: [...new Set(run.axe.flatMap((x) => x.incomplete))].sort()
      }
    if (run.windows) {
      browser.windows ??= {}
      browser.windows[suffix] = run.windows.map((w) => ({
        type: w.kind,
        supported: w.supported,
        sizes: w.widths?.length || 0
      }))
    }
    browser.profiles.push({
      id,
      checks: entry.checks,
      devices: run.devices.length,
      passed: run.passed,
      logSha256: hash(raw)
    })
  }
}
assert.equal(totals.externalRequests, 0)
assert.equal(totals.videoRequests, 0)
for (const name of ['chromium', 'webkit', 'firefox']) {
  for (const key of [
    'offline',
    'rehearse',
    'play',
    'timed',
    'library',
    'files',
    'windowPair',
    'tabs',
    'many',
    'longText',
    'isolated',
    'fullStore',
    'firstWrite',
    'readRetry',
    'dismissDraft',
    'clearance',
    'layout',
    'tapTargets',
    'colors',
    'deny',
    'touch320',
    'touch390'
  ]) {
    assert(seen.has(name + '-' + key + '-file'), name + ' · ' + key)
  }
  for (const key of ['tabs', 'windowPair']) assert(seen.has(name + '-' + key + '-http'), name + ' · ' + key)
}
for (const key of ['lostTab-file', 'lostTab-http', 'meter-file', 'meter-http', 'axe-file', 'bounds-file'])
  assert(seen.has('chromium-' + key), key)
console.log(JSON.stringify({ version: 1, sha256, bytes: bytes.length, totals, engines }, null, 2))
