// The playhead lives in script time. Typography and window dimensions never own it.
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
export const MAX_BODY = 300000
export const MAX_SCRIPTS = 300
export const defaults = Object.freeze({
  wpm: 130,
  size: 46,
  width: 78,
  leading: 134,
  cue: 31,
  contrast: 'night',
  family: 'system',
  guide: true,
  dim: true,
  mirrorX: false,
  mirrorY: false,
  countdown: 3,
  align: 'left',
  bold: false,
  keep: false,
  sensitivity: 48,
  hold: 550,
  showNotes: true,
  repeat: false
})
const ranges = {
  wpm: [40, 320],
  size: [16, 112],
  width: [40, 100],
  leading: [108, 200],
  cue: [12, 80],
  sensitivity: [20, 75],
  hold: [150, 2000]
}
const enums = {
  family: ['system', 'serif', 'mono'],
  contrast: ['night', 'paper', 'cream', 'green'],
  countdown: [0, 3, 5, 10],
  align: ['left', 'center', 'right']
}
export function settings(raw) {
  const s = { ...defaults }
  for (const [k, v] of Object.entries(raw || {})) {
    if (!Object.hasOwn(s, k)) continue
    if (Object.hasOwn(ranges, k) && Number.isFinite(v)) s[k] = clamp(Math.round(v), ...ranges[k])
    else if (Object.hasOwn(enums, k) && enums[k].includes(v)) s[k] = v
    else if (typeof v === 'boolean' && typeof s[k] === 'boolean') s[k] = v
  }
  return s
}
export const cleanTitle = (v) =>
  String(v || '')
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
export const fileName = (s) =>
  (cleanTitle(s) || 'Skript')
    .replace(/[/\\:*?"<>|]+/g, '-')
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '')
    .slice(0, 92) || 'Skript'
export const normalized = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
export function originalBreaks(raw, value) {
  if (raw === value) return raw
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : ''
  if (!raw.includes('\r')) return bom + value
  const old = normalized(raw)
  if (value === old) return raw
  const breaks = raw.match(/\r\n?|\n/g) || []
  const eol = breaks[0] || '\n'
  if (breaks.every((delimiter) => delimiter === eol)) return bom + value.replace(/\n/g, eol)
  // For a mixed file preserve untouched line endings on both sides of the edit.
  const len = Math.min(old.length, value.length)
  let left = 0,
    right = 0
  while (left < len && old[left] === value[left]) left++
  while (right < len - left && old[old.length - right - 1] === value[value.length - right - 1]) right++
  const cutoff = value.length - right
  let front = 0,
    tail = breaks.length - (value.slice(cutoff).match(/\n/g) || []).length
  return (
    bom +
    value.replace(/\n/g, (_, idx) => (idx < left ? breaks[front++] : idx >= cutoff ? breaks[tail++] : eol))
  )
}
export const displayTitle = (d) => cleanTitle(d?.title) || 'Ohne Titel'
export function id() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')
}
export function timecode(s, roundUp = false) {
  const n = Math.max(0, Math[roundUp ? 'ceil' : 'floor'](Number.isFinite(s) ? s : 0))
  const p = (k) => ('0' + k).slice(-2)
  return (n >= 3600 ? Math.floor(n / 3600) + ':' : '') + p(Math.floor(n / 60) % 60) + ':' + p(n % 60)
}
export function parse(text) {
  const body = normalized(text)
  const parts = [],
    events = [],
    markers = [],
    stops = [],
    hints = [],
    words = []
  let offset = 0,
    rest = 0
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    const at = offset + raw.indexOf(line)
    offset += raw.length + 1
    if (!line) continue
    const head = /^#{1,6}\s+(.+)$/.exec(line) || /^\[(?:marke|kapitel)\s*:\s*(.+)\]$/i.exec(line)
    const wait = /^\[pause(?:\s*:?\s+(\d{1,2}(?:[.,]\d)?)(?:\s*(?:s|sek\.?|sekunden?))?)?\]$/i.exec(line)
    const note = /^\[(?:regie|notiz)\s*:\s*(.+)\]$/i.exec(line)
    const stop = /^\[stopp?\]$/i.test(line)
    const base = {
      offset: at,
      endOffset: at + line.length,
      index: parts.length,
      startWord: words.length,
      pre: rest
    }
    if (head || wait || note || stop) {
      const type = head ? 'marker' : note ? 'note' : wait ? 'pause' : 'stop'
      const seconds = wait ? clamp(Number((wait[1] || '2').replace(',', '.')), 0.1, 99) : 0
      const name = head
        ? head[1].trim()
        : note
          ? note[1].trim()
          : wait
            ? 'Pause · ' + seconds.toLocaleString('de-DE') + ' s'
            : 'Stopp'
      const item = { ...base, type, name, seconds }
      if (head) markers.push(item)
      else if (stop) stops.push(item)
      else if (note) hints.push(item)
      if (wait) {
        rest += seconds
        parts.push(item)
      }
      events.push(item)
      continue
    }
    const tokens = []
    let em = false
    for (const match of line.matchAll(/\S+/gu)) {
      const tok = match[0],
        value = tok.replaceAll('**', '') || tok
      const accent = tok.startsWith('**') || em
      if ((tok.split('**').length - 1) % 2) em = !em
      const entry = {
        value,
        accent,
        offset: at + match.index,
        endOffset: at + match.index + tok.length,
        n: words.length
      }
      tokens.push(entry)
      words.push(entry)
    }
    if (tokens.length)
      parts.push({ ...base, type: 'speech', tokens, name: line.replaceAll('**', '').slice(0, 90) })
  }
  return { body, parts, words, events, markers, stops, hints, rest }
}
export const duration = (source, wpm) => (source.words.length * 60) / wpm + source.rest
export function upper(arr, n, key) {
  let lo = 0,
    hi = arr.length
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1)
    if (arr[mid][key] <= n) lo = mid + 1
    else hi = mid
  }
  return lo
}
export function timeline(source, wpm) {
  const step = 60 / wpm,
    total = duration(source, wpm)
  const timed = (p) => {
    const start = p.startWord * step + p.pre
    const seconds = p.type === 'speech' ? step * p.tokens.length : p.seconds
    return { ...p, start, seconds, end: start + seconds }
  }
  const parts = source.parts.map(timed),
    speech = parts.filter((p) => p.type === 'speech')
  const events = source.events.map(timed),
    markers = events.filter((t) => t.type === 'marker')
  const stops = events.filter((t) => t.type === 'stop' && t.start > 0.00001 && t.start < total - 0.00001)
  const hints = events.filter((t) => t.type === 'note')
  const segment = (t) => parts[Math.max(0, upper(parts, t + 1e-8, 'start') - 1)]
  const marker = (t) => markers[upper(markers, t + 1e-8, 'start') - 1]
  const progress = (t) => {
    const p = segment(t)
    if (!p) return 0
    return p.startWord + (p.tokens ? clamp((t - p.start) / step, 0, p.tokens.length) : 0)
  }
  function atOffset(n) {
    if (!parts.length || n <= 0) return 0
    const i = upper(parts, n, 'offset') - 1,
      p = parts[i]
    if (!p) return 0
    if (n >= p.endOffset) return p.end
    if (p.type !== 'speech') return p.start
    const token = Math.max(0, upper(p.tokens, n, 'offset') - 1)
    return p.start + step * token
  }
  function anchor(time) {
    const seg = segment(time)
    if (!seg || time <= 0) return { n: 0, ratio: 0 }
    if (time >= total - 1e-8) return { n: source.body.length, ratio: 0, finish: true }
    if (!seg.tokens) return { n: seg.offset, ratio: clamp((time - seg.start) / seg.seconds, 0, 1) }
    const f = clamp((time - seg.start) / step, 0, seg.tokens.length - 1e-9)
    return { n: seg.tokens[Math.floor(f)].offset, ratio: f % 1 }
  }
  function restore(a) {
    if (!a || !Number.isFinite(a.n)) return 0
    if (a.finish) return total
    const t = atOffset(a.n)
    return clamp(
      t + (segment(t)?.type === 'pause' ? segment(t).seconds : step) * clamp(Number(a.ratio) || 0, 0, 1),
      0,
      total
    )
  }
  return {
    source,
    step,
    wpm,
    total,
    parts,
    events,
    speech,
    markers,
    hints,
    stops,
    progress,
    atOffset,
    anchor,
    restore,
    segment,
    marker
  }
}
// Anchor an open take outside an edited slice. A change at the playhead restarts only that slice.
export function reanchor(a, before, after) {
  if (!a || a.n === 0 || before === after) return a
  let i = 0,
    end = 0
  const len = Math.min(before.length, after.length)
  while (i < len && before[i] === after[i]) i++
  if (a.n < i) return a
  while (end < len - i && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
  if (a.n >= before.length - end && end > 0) return { ...a, n: a.n + after.length - before.length }
  return { n: i, ratio: 0 }
}
export function offsetForChapter(tl, time, dir) {
  const rows = tl.markers.length ? tl.markers : tl.speech
  if (dir > 0) return rows[upper(rows, time + 0.001, 'start')]?.start ?? tl.total
  return rows[upper(rows, time - 0.22, 'start') - 1]?.start ?? 0
}
export function advance(tl, t, delta) {
  const max = clamp(t + Math.max(delta, 0), 0, tl.total)
  const stop = tl.stops[upper(tl.stops, t + 1e-7, 'start')]
  if (stop && stop.start <= max + 1e-8) return { time: stop.start, reason: 'stop' }
  return { time: max, reason: max >= tl.total - 1e-8 ? 'end' : '' }
}
export function formatCount(n, one, many) {
  return n.toLocaleString('de-DE') + ' ' + (n === 1 ? one : many)
}

// Rate is rounded to a whole word per minute, after accounting for timed cues.
export function targetRate(source, goal) {
  const pair = /^(\d{1,5}):([0-5]\d)$/.exec(goal.trim())
  if (!pair) throw Error('Nutze Minuten und zwei Sekundenstellen, etwa 2:30.')
  const talking = Number(pair[1]) * 60 + Number(pair[2]) - source.rest
  if (talking <= 0) throw Error('Die Sendezeit muss länger als die festen Pausen sein.')
  if (!source.words.length) throw Error('Ergänze zuerst Sprechtext.')
  const wpm = Math.round((source.words.length * 60) / talking)
  if (wpm > 320 || wpm < 40) {
    const times = (s) => {
      const t = Math.ceil(duration(source, s))
      return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
    }
    throw Error(
      'Bei 40 bis 320 Wörtern pro Minute dauert der Text etwa ' +
        times(320) +
        ' bis ' +
        times(40) +
        ' Minuten.'
    )
  }
  return wpm
}
