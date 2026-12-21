import { clamp, advance, timeline } from './model.js'

export const supportsVoice = () =>
  Boolean(
    window.isSecureContext &&
    navigator.mediaDevices?.getUserMedia &&
    (window.AudioContext || window.webkitAudioContext)
  )
export function levelDb(samples) {
  let sum = 0
  for (const x of samples) sum += x * x
  return Math.max(-100, 10 * Math.log10(Math.max(1e-10, sum / samples.length)))
}
// No connection to the audio output. Only a short metering buffer is read and reused.
class Level {
  constructor() {
    this.close()
  }
  async start(lost) {
    this.close()
    const generation = this.sequence
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!supportsVoice()) throw Error('Mikrofonsteuerung ist in diesem Browser nicht verfügbar.')
    const context = (this.ctx = new Ctx())
    const resume = context.resume().catch(() => {})
    const stream = await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false }
    })
    if (generation !== this.sequence) {
      for (const tr of stream.getTracks()) tr.stop()
      return
    }
    this.stream = stream
    await resume
    if (generation !== this.sequence) return
    const track = stream.getAudioTracks()[0]
    if (!track || track.readyState === 'ended' || context.state !== 'running')
      throw Error('Mikrofon unterbrochen.')
    track.onended = lost
    this.source = context.createMediaStreamSource(stream)
    this.meter = context.createAnalyser()
    this.meter.fftSize = 2048
    this.source.connect(this.meter)
    this.buf = new Float32Array(this.meter.fftSize)
    this.last = -Infinity
    this.above = 0
  }
  active(now, prefs) {
    if (!this.meter || this.ctx?.state !== 'running') return false
    this.meter.getFloatTimeDomainData(this.buf)
    const db = (this.db = levelDb(this.buf))
    this.above = db >= -prefs.sensitivity ? this.above + 1 : 0
    if (this.above >= 2) this.last = now
    return now - this.last <= prefs.hold
  }
  close() {
    this.sequence = (this.sequence || 0) + 1
    for (const track of this.stream?.getTracks() || []) {
      track.onended = null
      track.stop()
    }
    try {
      this.source?.disconnect()
      this.meter?.disconnect()
    } catch {}
    this.ctx?.close().catch(() => {})
    this.stream = null
    this.ctx = null
    this.source = null
    this.meter = null
    this.db = -100
    this.buf = null
  }
}
export class Transport {
  constructor(prefs, callbacks) {
    this.prefs = prefs
    this.cb = callbacks
    this.time = 0
    this.state = 'idle'
    this.voice = new Level()
    this.arm = false
    this.waiting = false
    this.frame = 0
    this.driver = null
    this.requestNo = 0
    this.remaining = 0
    this.lock = null
    this.lockNo = 0
  }
  get moving() {
    return ['request', 'count', 'play'].includes(this.state)
  }
  load(source) {
    this.halt()
    this.arm = false
    this.tl = timeline(source, this.prefs.wpm)
    this.time = 0
    this.state = 'idle'
  }
  speed(wpm) {
    const a = this.tl.anchor(this.time)
    this.prefs.wpm = wpm
    this.tl = timeline(this.tl.source, wpm)
    this.time = this.tl.restore(a)
    this.last = performance.now()
    this.cb.layout()
    this.cb.update(true)
  }
  seek(value, freeze = true) {
    if (!Number.isFinite(value)) return
    const next = clamp(value, 0, this.tl.total)
    if (freeze || this.state !== 'play' || next >= this.tl.total || this.state === 'request') this.halt()
    this.time = next
    if (!this.moving) this.state = !next ? 'idle' : next === this.tl.total ? 'end' : 'paused'
    this.last = performance.now()
    this.cb.update(true)
  }
  halt() {
    this.cancelFrame()
    this.requestNo++
    this.voice.close()
    this.releaseLock()
    this.state = 'paused'
    this.waiting = false
    this.remaining = 0
  }
  pause(reason = 'paused') {
    this.halt()
    this.state = reason
    this.cb.update(true)
  }
  mic(enabled) {
    if (this.moving) this.pause()
    this.arm = enabled
    this.cb.update(true)
  }
  async run() {
    if (!this.tl.source.words.length || this.moving) return
    if (this.time >= this.tl.total - 1e-7) this.time = 0
    const id = ++this.requestNo
    this.acquireLock()
    if (this.arm) {
      this.state = 'request'
      this.cb.update(true)
      try {
        await this.voice.start(() => {
          if (id === this.requestNo) {
            this.arm = false
            this.pause()
            this.cb.warn('Mikrofon getrennt. Aktiviere es bei Bedarf erneut.')
          }
        })
      } catch {
        if (id === this.requestNo) {
          this.arm = false
          this.pause()
          this.cb.warn('Mikrofon nicht verfügbar. Beim nächsten Start läuft der Text ohne Mikrofon.')
        }
        return
      }
      if (id !== this.requestNo) return
    }
    this.last = performance.now()
    this.remaining = this.time === 0 ? this.prefs.countdown : 0
    this.state = this.remaining > 0 ? 'count' : 'play'
    this.waiting = this.arm
    this.cb.update(true)
    this.kick()
  }
  toggle() {
    if (this.moving) this.pause()
    else return this.run()
  }
  releaseLock() {
    ++this.lockNo
    this.lock?.release().catch(() => {})
    this.lock = null
  }
  async acquireLock() {
    this.releaseLock()
    if (!this.prefs.keep) return
    const w = this.cb.window()
    if (!w?.navigator?.wakeLock) return
    const id = this.lockNo
    try {
      const next = await w.navigator.wakeLock.request('screen')
      if (id !== this.lockNo || !this.moving) {
        next.release().catch(() => {})
        return
      }
      this.lock = next
    } catch {
      if (id === this.lockNo) this.cb.warn('Der Bildschirm kann durch den Browser dunkel werden.')
    }
  }
  cancelFrame() {
    if (this.driver && !this.driver.closed && this.frame) this.driver.cancelAnimationFrame(this.frame)
    this.frame = 0
  }
  kick() {
    this.cancelFrame()
    if (!this.moving || this.state === 'request') return
    this.driver = this.cb.window()
    if (!this.driver) {
      this.pause()
      return
    }
    this.frame = this.driver.requestAnimationFrame(() => this.step())
  }
  visibility() {
    if (!this.moving) return
    if (!this.cb.window()) {
      this.pause()
      return
    }
    this.acquireLock()
    this.kick()
  }
  step() {
    this.frame = 0
    if (!this.moving) return
    const now = performance.now()
    let delta = Math.max(0, now - this.last) / 1000
    this.last = now
    if (delta > 1.75) {
      this.pause()
      this.cb.warn('Die Anzeige war unterbrochen. Lies hier weiter.')
      return
    }
    if (this.state === 'count') {
      const prev = Math.ceil(this.remaining)
      this.remaining -= delta
      if (this.remaining > 0) {
        if (prev !== Math.ceil(this.remaining)) this.cb.update()
        this.kick()
        return
      }
      this.state = 'play'
      delta = -this.remaining
      this.remaining = 0
    }
    const cue = this.tl.segment(this.time)
    this.waiting = this.arm && !this.voice.active(now, this.prefs) && cue?.type !== 'pause'
    if (!this.waiting) {
      const next = advance(this.tl, this.time, delta)
      this.time = next.time
      if (next.reason === 'end' && this.prefs.repeat) {
        this.time = 0
        this.remaining = this.prefs.countdown
        if (this.remaining) this.state = 'count'
      } else if (next.reason) {
        this.pause(next.reason)
        return
      }
    }
    this.cb.update()
    this.kick()
  }
}
