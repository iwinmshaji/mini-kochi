export class SimClock {
  constructor({ real = Date.now, tick = () => performance.now() } = {}) {
    this.real = real
    this.tick = tick
    this.reset()
  }

  now() {
    if (this.live) return this.real()
    return this.base + (this.playing ? (this.tick() - this.mark) * this.rate : 0)
  }

  hold(ms = this.now()) {
    this.base = ms
    this.mark = this.tick()
    this.live = false
  }

  seek(ms) {
    this.hold(ms)
  }

  speed(rate) {
    this.hold()
    this.rate = rate
    this.playing = true
  }

  toggle() {
    this.hold()
    this.playing = !this.playing
  }

  reset() {
    this.live = true
    this.rate = 1
    this.playing = true
  }
}
