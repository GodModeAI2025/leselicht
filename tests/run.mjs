import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { artifact, engines, runCase, url, server, hash, browserOptions } from './driver.mjs'
import { play, timed, many, rehearse } from './reader.mjs'

import { library, files } from './library.mjs'
import { tabs, isolated, lostTab, fullStore, firstWrite, readRetry, dismissDraft } from './consistency.mjs'
import { windowPair, deny, meter, fakeAudio, clearance, offline } from './companion.mjs'
import { layout, axe, colors, touch, targets as tapTargets } from './appearance.mjs'
const mobile = (width, height) => ({
  fn: touch,
  context: { viewport: { width, height }, hasTouch: true, deviceScaleFactor: 1 }
})
import { longText, bounds } from './limits.mjs'
const all = {
  dismissDraft,
  offline,
  rehearse,
  clearance,
  firstWrite,
  readRetry,
  tapTargets: { fn: tapTargets, context: { hasTouch: true } },
  fullStore,
  many,
  longText,
  bounds: { fn: bounds, engines: ['chromium'] },
  axe,
  layout,
  colors,
  touch320: mobile(320, 640),
  touch390: mobile(390, 844),
  windowPair: { fn: windowPair, origins: ['file', 'http'] },
  deny: { fn: deny, denyVoice: true },
  meter: { fn: meter, voice: true, engines: ['chromium'], origins: ['file', 'http'] },
  play,
  timed,
  library,
  files,
  tabs: { fn: tabs, origins: ['http', 'file'] },
  isolated,
  lostTab: { fn: lostTab, origins: ['http', 'file'], engines: ['chromium'], crash: true }
}
const targets = (process.env.ENGINES || 'chromium,webkit,firefox').split(',')
const subset = (process.env.CASES || Object.keys(all).join(',')).split(',')
const reports = []
const host = await server()
const start = new Date().toISOString()
await mkdir(artifact, { recursive: true })
try {
  for (const name of subset) if (!Object.hasOwn(all, name)) throw Error('Prüffall fehlt ' + name)
  for (const engine of targets) {
    const args = engine === 'chromium' && subset.includes('meter') ? await fakeAudio(artifact) : []
    const b = await engines[engine].launch(browserOptions(engine, { args }))
    try {
      for (const name of subset) {
        const settings = typeof all[name] === 'function' ? { fn: all[name] } : all[name]
        if (settings.engines && !settings.engines.includes(engine)) continue
        for (const where of settings.origins || ['file']) {
          const r = await runCase(
            engine,
            b,
            name,
            where === 'http' ? host.http : url,
            settings.fn,
            settings
          )
          reports.push(r)
        }
      }
    } finally {
      await b.close()
    }
  }
} finally {
  host.close()
}
const results = reports.map(({ engine, version, name, source, steps, results, passed }) => ({
  engine,
  version,
  name,
  source,
  steps: steps.length,
  passed,
  checks: results.filter((x) => x.ok).length
}))
const overview = { sha256: hash, start, finish: new Date().toISOString(), results }
await writeFile(join(artifact, 'summary.json'), JSON.stringify(overview, null, 2) + '\n')
if (!results.length || results.some((r) => !r.passed)) process.exitCode = 1
