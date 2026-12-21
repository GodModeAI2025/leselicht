import { id, cleanTitle, displayTitle, MAX_SCRIPTS, MAX_BODY } from './model.js'
import { examples } from './examples.js'

const pref = 'leselicht.1.'
const rescue = pref + 'draft.'
const channelName = pref + 'change'
export const sys = {
  read(key, fallback = null) {
    try {
      return JSON.parse(localStorage.getItem(pref + key) ?? 'null') ?? fallback
    } catch {
      return fallback
    }
  },
  write(key, val) {
    try {
      localStorage.setItem(pref + key, JSON.stringify(val))
      return true
    } catch {
      return false
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(pref + key)
    } catch {}
  }
}
const message =
  'Speichern nicht möglich. Sichere eine Kopie als Datei und prüfe den freien Browserspeicher.'
const equals = (a, b) =>
  a && b && a.body === b.body && a.title === b.title && a.star === b.star && a.trash === b.trash
const tick = () => Date.now()
export function makeDoc(item = {}) {
  return {
    id: id(),
    rev: id(),
    title: cleanTitle(item.title),
    body: typeof item.body === 'string' ? item.body : '',
    created: tick(),
    updated: tick(),
    star: item.star === true,
    trash: item.trash === true
  }
}
const latestFirst = (a, b) => b.updated - a.updated || a.id.localeCompare(b.id)
function valid(d) {
  return (
    d &&
    typeof d === 'object' &&
    typeof d.id === 'string' &&
    /^[a-f\d]{32}$/.test(d.id) &&
    typeof d.rev === 'string' &&
    typeof d.body === 'string' &&
    d.body.length <= MAX_BODY &&
    typeof d.title === 'string' &&
    d.title.length <= 120 &&
    Number.isFinite(d.updated) &&
    Number.isFinite(d.created)
  )
}
const call = (r) =>
  new Promise((yes, no) => {
    r.onsuccess = () => yes(r.result)
    r.onerror = () => no(r.error)
  })
async function database() {
  const request = indexedDB.open('leselicht-1', 1)
  request.onupgradeneeded = () => {
    const db = request.result
    db.createObjectStore('docs', { keyPath: 'id' })
    const history = db.createObjectStore('history', { keyPath: 'rev' })
    history.createIndex('byDoc', 'id')
    db.createObjectStore('meta')
  }
  let failure = false,
    timer
  try {
    return await Promise.race([
      call(request).then((db) => {
        if (failure) db.close()
        return db
      }),
      new Promise((_, no) => {
        timer = setTimeout(() => {
          failure = true
          no(Error('Zeitüberschreitung'))
        }, 4200)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}
function transaction(db, mode, run) {
  const tx = db.transaction(['docs', 'history', 'meta'], mode)
  const docs = tx.objectStore('docs'),
    history = tx.objectStore('history'),
    meta = tx.objectStore('meta')
  const done = new Promise((yes, no) => {
    tx.oncomplete = () => yes()
    tx.onabort = () => no(tx.error || Error(message))
  })
  return Promise.all([
    done,
    Promise.resolve()
      .then(() =>
        run({
          get: (key) => call(docs.get(key)),
          count: () => call(docs.count()),
          all: () => call(docs.getAll()),
          save: (d) => call(docs.put(d)),
          remove: (key) => call(docs.delete(key)),
          list: (key) => call(history.index('byDoc').getAll(key)),
          remember: (d) => call(history.put(d)),
          forget: (rev) => call(history.delete(rev)),
          stamp: (v) => call(meta.put(v, 'change')),
          version: () => call(meta.get('change'))
        })
      )
      .catch((e) => {
        try {
          tx.abort()
        } catch {}
        throw e
      })
  ]).then(([, result]) => result)
}
function memory() {
  let data = { d: new Map(), h: new Map(), stamp: null }
  return async (mode, fn) => {
    const store =
      mode === 'readwrite' ? { d: new Map(data.d), h: new Map(data.h), stamp: data.stamp } : data
    const result = await fn({
      get: (k) => store.d.get(k),
      count: () => store.d.size,
      all: () => [...store.d.values()],
      save: (d) => store.d.set(d.id, d),
      remove: (k) => store.d.delete(k),
      list: (k) => [...store.h.values()].filter((d) => d.id === k),
      remember: (d) => store.h.set(d.rev, d),
      forget: (k) => store.h.delete(k),
      stamp: (s) => {
        store.stamp = s
      },
      version: () => store.stamp
    })
    if (mode === 'readwrite') data = store
    return result
  }
}
export class Library {
  constructor(notify) {
    this.docs = new Map()
    this.pend = new Map()
    this.owner = id()
    this.notify = notify
    this.lastSnapshot = new Map()
    this.chain = Promise.resolve()
    this.stamp = ''
    this.sessionOnly = false
  }
  async open() {
    const init = () =>
      this.transact('readwrite', async (t) => {
        if (!(await t.count())) {
          const first = await t.version()
          const samples = first ? [{ title: 'Neues Skript' }] : examples
          for (const [i, d] of samples.entries())
            await t.save({ ...makeDoc(d), updated: tick() - 1000 * i })
          await t.stamp(id())
        }
        return { docs: await t.all(), stamp: await t.version() }
      })
    let data
    try {
      const db = (this.db = await database())
      db.onversionchange = () => {
        db.close()
        this.notify('failure', message)
      }
      this.transact = (mode, fn) => transaction(db, mode, fn)
      data = await init()
    } catch {
      // Browsers can permit IDB open and reject the first write.
      this.db?.close()
      this.sessionOnly = true
      this.transact = memory()
      data = await init()
    }
    if (!data.docs.every(valid))
      throw Error('Eine gespeicherte Fassung ist beschädigt. Die Daten bleiben erhalten.')
    this.docs = new Map(data.docs.map((d) => [d.id, d]))
    this.stamp = data.stamp
    if (!this.sessionOnly) {
      try {
        this.channel = new BroadcastChannel(channelName)
        this.channel.onmessage = () => this.notify('external')
      } catch {}
    }
  }
  get records() {
    return [...this.docs.values()].sort(latestFirst)
  }
  get(key) {
    return this.docs.get(key)
  }
  job(fn) {
    const next = this.chain.then(fn)
    this.chain = next.catch(() => {})
    return next
  }
  // A dialog can span several remote writes. Read at download time without replacing
  // what is being read on the other screen. Keep emergency exports possible after I/O failure.
  async latest(key) {
    const local = () => (key ? this.get(key) : this.records)
    if (this.sessionOnly) return local()
    try {
      await this.flush()
      return await this.job(() =>
        this.transact('readonly', async (t) => {
          if (key) {
            const doc = await t.get(key)
            if (doc && !valid(doc)) throw Error(message)
            return doc
          }
          const list = await t.all()
          if (!list.every(valid)) throw Error(message)
          return list.sort(latestFirst)
        })
      )
    } catch {
      this.notify('failure', message)
      return local()
    }
  }
  async changed() {
    if (this.sessionOnly) return null
    return this.job(() =>
      this.transact('readonly', async (t) => {
        const stamp = await t.version()
        if (stamp === this.stamp) return null
        const docs = await t.all()
        if (!docs.every(valid)) throw Error('Lesefehler. Die geöffneten Texte bleiben unverändert.')
        return { stamp, docs }
      })
    )
  }
  update(data) {
    if (this.pend.size) return
    this.docs = new Map(data.docs.map((d) => [d.id, d]))
    this.stamp = data.stamp
  }
  signal() {
    try {
      this.channel?.postMessage({ type: 'changed' })
    } catch {}
  }
  stash(key) {
    const d = this.pend.get(key)
    if (d && !this.sessionOnly) {
      this.stashOk = sys.write('draft.' + key + '.' + this.owner, { doc: d, saved: tick() })
    }
  }
  recoverable() {
    const entries = []
    if (this.sessionOnly) return entries
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k?.startsWith(rescue) || k.endsWith(this.owner)) continue
        try {
          const entry = JSON.parse(localStorage.getItem(k))
          if (!valid(entry.doc) || !Number.isFinite(entry.saved)) continue
          if (!equals(this.get(entry.doc.id), entry.doc))
            entries.push({ doc: entry.doc, saved: entry.saved, key: k })
        } catch {}
      }
    } catch {}
    return entries
  }
  forgetDraft(entry) {
    if (!entry.key?.startsWith(rescue)) return
    try {
      const current = JSON.parse(localStorage.getItem(entry.key))
      if (entry.saved === current?.saved && equals(current.doc, entry.doc))
        localStorage.removeItem(entry.key)
    } catch {}
  }
  edit(key, patch) {
    const d = this.get(key)
    if (!d) return
    const n = { ...d, ...patch, updated: tick() }
    if (equals(d, n)) return
    if (!valid(n)) throw Error('Dieser Text ist für ein einzelnes Skript zu lang.')
    this.docs.set(key, n)
    this.pend.set(key, n)
    this.stash(key)
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush().catch(() => {}), 210)
    this.notify('dirty', key)
  }
  async snapshot(t, current, force) {
    if (!current || (!current.body && !current.title)) return
    if (!force && this.lastSnapshot.has(current.id) && tick() - this.lastSnapshot.get(current.id) < 120000)
      return
    const versions = (await t.list(current.id)).sort((a, b) => b.saved - a.saved)
    if (versions[0]?.body === current.body && versions[0]?.title === current.title) return
    await t.remember({ ...current, saved: tick() })
    for (const old of versions.slice(11)) await t.forget(old.rev)
  }
  flush(force = false) {
    clearTimeout(this.timer)
    return this.job(async () => {
      while (this.pend.size) {
        const [key, d] = this.pend.entries().next().value
        let result
        try {
          result = await this.transact('readwrite', async (t) => {
            const current = await t.get(key)
            if (equals(current, d)) return { d: current }
            const conflict = !current || current.rev !== d.rev
            if (conflict && (await t.count()) >= MAX_SCRIPTS)
              throw Error('Kein Platz für eine Konfliktkopie. Sichere den Entwurf als Textdatei.')
            let n
            if (conflict) {
              n = makeDoc({
                ...d,
                trash: false,
                title: displayTitle(d).slice(0, 98) + ' · parallele Fassung'
              })
            } else {
              const snapshot = current.body !== d.body || current.title !== d.title
              if (snapshot) await this.snapshot(t, current, force)
              n = { ...d, rev: id() }
            }
            await t.save(n)
            await t.stamp(id())
            return { d: n, conflict, current }
          })
        } catch (e) {
          this.notify('failure', e.message?.startsWith('Kein Platz') ? e.message : message)
          throw Error(message, { cause: e })
        }
        const { d: n, conflict, current } = result
        const latest = this.pend.get(key)
        this.pend.delete(key)
        this.docs.set(n.id, n)
        if (current && current.rev !== n.rev && (current.body !== d.body || current.title !== d.title)) {
          if (force || !this.lastSnapshot.has(key) || tick() - this.lastSnapshot.get(key) >= 120000)
            this.lastSnapshot.set(key, tick())
        }
        if (conflict) {
          if (current) this.docs.set(key, current)
          else this.docs.delete(key)
        }
        if (latest && latest !== d) {
          const queued = { ...latest, id: n.id, rev: n.rev }
          if (conflict) {
            queued.trash = false
            queued.title = n.title
          }
          this.docs.set(n.id, queued)
          this.pend.set(n.id, queued)
          this.stash(n.id)
        }
        if (!this.pend.has(key)) sys.remove('draft.' + key + '.' + this.owner)
        if (conflict) this.notify('conflict', { from: key, to: n.id })
        this.signal()
        this.notify('saved', n.id)
      }
    })
  }
  async add(items) {
    if (!items.length || items.some((x) => typeof x.body !== 'string' || x.body.length > MAX_BODY))
      throw Error('Die Datei enthält kein passendes Skript.')
    const list = items.map((d, i) => ({ ...makeDoc(d), updated: tick() - i }))
    return this.job(async () => {
      await this.transact('readwrite', async (t) => {
        if ((await t.count()) + list.length > MAX_SCRIPTS)
          throw Error('Die Bibliothek hat Platz für 300 Skripte. Leere bei Bedarf den Papierkorb.')
        for (const d of list) await t.save(d)
        await t.stamp(id())
      })
      for (const d of list) this.docs.set(d.id, d)
      this.signal()
      this.notify('added')
      return list
    })
  }
  async discard(d) {
    return this.job(async () => {
      await this.transact('readwrite', async (t) => {
        const fresh = await t.get(d.id)
        if (!fresh?.trash || fresh.rev !== d.rev)
          throw Error('Das Skript hat sich geändert. Öffne den Papierkorb erneut.')
        const past = await t.list(d.id)
        for (const v of past) await t.forget(v.rev)
        await t.remove(d.id)
        await t.stamp(id())
      })
      this.docs.delete(d.id)
      sys.remove('pos.' + d.id)
      sys.remove('take.' + d.id)
      this.signal()
    })
  }
  versions(key) {
    return this.job(() =>
      this.transact('readonly', async (t) => (await t.list(key)).sort((a, b) => b.saved - a.saved))
    )
  }
  manual(d) {
    return this.job(() =>
      this.transact('readwrite', async (t) => {
        const current = await t.get(d.id)
        if (!current || current.rev !== d.rev)
          throw Error('Die Fassung hat sich geändert. Bitte erneut öffnen.')
        await this.snapshot(t, current, true)
        this.lastSnapshot.set(d.id, tick())
      })
    )
  }
}
