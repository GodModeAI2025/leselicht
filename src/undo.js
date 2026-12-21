// One local history for ordinary input, imported text inserted at the cursor and cues.
// Navigation and changes from other tabs reset it. Committed versions live separately.
export class TextChanges {
  constructor() {
    this.reset()
  }
  reset() {
    this.back = []
    this.forward = []
    this.lastKind = ''
    this.lastTime = 0
    this.lastEnd = -1
  }
  point(body, selection) {
    return { body, selection }
  }
  add(body, prior, now, type) {
    const at = performance.now()
    const common = ['insertText', 'deleteContentBackward', 'deleteContentForward'].includes(type)
    const together =
      common &&
      type === this.lastKind &&
      at - this.lastTime < 650 &&
      prior[0] === prior[1] &&
      prior[0] === this.lastEnd &&
      this.forward.length === 0
    if (!together) {
      this.back.push(this.point(body, prior))
      this.limit()
    }
    this.lastKind = type
    this.lastTime = at
    this.lastEnd = now[1]
    this.forward.length = 0
  }
  limit() {
    let count = this.back.reduce((n, x) => n + x.body.length, 0)
    while (this.back.length > 100 || count > 3000000) count -= this.back.shift().body.length
  }
  move(next, body, selection) {
    const from = next ? this.forward : this.back
    const to = next ? this.back : this.forward
    const entry = from.pop()
    if (!entry) return null
    to.push(this.point(body, selection))
    this.lastKind = ''
    return entry
  }
}
