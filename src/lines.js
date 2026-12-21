import { clamp, upper } from './model.js'
const stacks = {
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, Consolas, monospace'
}
const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('de', { granularity: 'grapheme' }) : null
function* graphemes(text) {
  if (segmenter) {
    for (const x of segmenter.segment(text)) yield x.segment
  } else yield* text
}
// Both windows share a timestamp. Each window wraps at its own width.
// Neither line count nor measured pixels are written to the saved playhead.
export function wrap(timeline, limit, measure) {
  const rows = []
  let row
  function add(token, t0, t1, paragraph) {
    const gap = row ? measure(' ') : 0
    const w = measure(token.value)
    if (row && row.pixels + gap + w > limit) row = null
    if (!row) {
      row = { content: [], start: t0, end: t1, pixels: 0, p: paragraph }
      rows.push(row)
    }
    row.pixels += w + (row.content.length ? gap : 0)
    row.content.push({ text: token.value, accent: token.accent })
    row.end = t1
  }
  for (const p of timeline.speech) {
    row = null
    for (const [i, t] of p.tokens.entries()) {
      const start = p.start + i * timeline.step
      if (measure(t.value) <= limit) {
        add(t, start, start + timeline.step, p.index)
        continue
      }
      row = null
      let part = '',
        offset = 0
      function split() {
        const a = offset / t.value.length
        offset += part.length
        add(
          { value: part, accent: t.accent },
          start + timeline.step * a,
          start + (timeline.step * offset) / t.value.length,
          p.index
        )
        row = null
        part = ''
      }
      for (const g of graphemes(t.value)) {
        if (part && measure(part + g) > limit) split()
        part += g
      }
      if (part) split()
    }
  }
  return rows
}
export function geometry(rows, height) {
  const points = []
  let y = 0
  for (const [i, r] of rows.entries()) {
    const prev = rows[i - 1]
    if (prev) y += height * (r.p === prev.p ? 1 : 1.28)
    r.y = y
    const gap = prev && r.start > prev.end + 1e-6
    // A cue puts the next passage at the guide. During the specified silence nothing moves.
    if (gap) points.push({ time: prev.end, y })
    r.time = !prev || gap || r.p !== prev.p ? r.start : (r.start + r.end) / 2
    points.push({ time: r.time, y })
  }
  function position(t) {
    if (!points.length) return 0
    const i = upper(points, t, 'time'),
      a = points[i - 1],
      b = points[i]
    if (!a) return points[0].y
    if (!b) return a.y
    return a.y + (b.y - a.y) * clamp((t - a.time) / Math.max(1e-8, b.time - a.time), 0, 1)
  }
  function clock(y) {
    if (!points.length) return 0
    const i = upper(points, y, 'y'),
      a = points[i - 1],
      b = points[i]
    if (!a) return 0
    if (!b) return a.time
    return a.time + (b.time - a.time) * clamp((y - a.y) / (b.y - a.y), 0, 1)
  }
  function index(y) {
    const i = upper(rows, y, 'y')
    if (i <= 0) return 0
    return rows[i] && rows[i].y - y < y - rows[i - 1].y ? i : i - 1
  }
  return { rows, height, position, clock, index }
}
export function makeLayout(host, prefs, timeline, header = 0, overlay = 0) {
  const w = host.clientWidth,
    h = host.clientHeight
  if (!w || !h) return null
  const win = host.ownerDocument.defaultView
  const root =
    Number.parseFloat(win.getComputedStyle(host.ownerDocument.documentElement).fontSize) / 16 || 1
  const inset = Math.min(56, Math.max(24, w * 0.054))
  const width = Math.max(2, Math.min(w - inset * 2, Math.max(108, (w * prefs.width) / 100)))
  // Scale the entire control range for narrow windows. Every step still changes the type size.
  const base = Math.min(46, Math.max(28, w / 12.5), Math.max(24, h / 3.5))
  const target =
    prefs.size <= 46 ? 16 + ((prefs.size - 16) * (base - 16)) / 30 : base + ((prefs.size - 46) * base) / 46
  // Reserve room for the visible controls even when they later fade. Hiding them
  // must never change where a word sits relative to the camera.
  const usable = h - overlay
  const room = Math.max(12, usable - header - 12)
  const px = Math.max(9, Math.min(target * root, room / (prefs.leading / 100)))
  const height = Math.ceil((px * prefs.leading) / 100)
  const family = stacks[prefs.family] || stacks.system
  const weight = prefs.bold ? 700 : prefs.family === 'system' ? 550 : 400
  const context = host.ownerDocument.createElement('canvas').getContext('2d')
  const cache = new Map()
  if (context) {
    context.font = weight + ' ' + px + 'px ' + family
    context.fontKerning = 'none'
  }
  function measure(s) {
    if (cache.has(s)) return cache.get(s)
    const n = context ? context.measureText(s).width : s.length * px * 0.78
    if (s.length < 130 && cache.size < 25000) cache.set(s, n)
    return n
  }
  const desired = (h * prefs.cue) / 100
  const lowHead = desired < header + height / 2 + 5 && desired < usable / 2
  const low = (lowHead ? 0 : header) + height / 2 + 5
  const high = usable - (lowHead ? header : 0) - height / 2 - 5
  const guide = clamp(desired, low, Math.max(low, high))
  const lines = geometry(wrap(timeline, width - 2, measure), height)
  const x = (w - width) / 2
  return { ...lines, w, h, guide, x, width, px, family, weight, lowHead }
}
