import { Map as MapView, setWorkerUrl } from 'maplibre-gl'
import { Timetable } from '@/lib/timetable'
import { WEEKDAYS, clockText, kochiClock } from '@/lib/time'
import { TILES, getJson } from './fetch.js'
import { Track, clamp, lerp, smooth, toLonLat } from './geo.js'
import { Labels } from './labels.js'
import { Scene } from './scene.js'
import { css, palette, sun } from './sky.js'
import { colours, style } from './style.js'

const FLAT = 20
const TILTED = 60
const NONE = { top: 0, bottom: 0, left: 0, right: 0 }
const HOME = 'MGRD'
const LEVELS = [
  { pixels: 1, shadows: 4, trees: true, blur: true, below: 48 },
  { pixels: 0.85, shadows: 10, trees: true, blur: true, below: 42 },
  { pixels: 0.8, shadows: 16, trees: true, blur: false, below: 27 },
  { pixels: 0.6, shadows: Infinity, trees: false, blur: false, below: 0 }
]

export class Engine {
  #listeners = new Set()
  #snapshot = null
  #print = ''
  #frames = []
  #painted = ''
  #abort = new AbortController()

  constructor({ map: container, tags, tip, stations, line, reduced = false, onFail }) {
    this.mobile = Math.min(innerWidth, innerHeight) < 600
    this.reduced = reduced
    this.onFail = onFail
    this.table = new Timetable(stations, date => getJson(`/api/timetable?date=${date}`))
    this.track = new Track(line.points, line.km)
    this.scene = new Scene(this.track, stations, { mobile: this.mobile })
    this.scene.still = reduced
    this.sky = { rain: 0, cloud: 0, goal: { rain: 0, cloud: 0 } }
    this.selected = null
    this.follow = null
    this.level = 0
    this.view = this.mobile
      ? { center: [76.2822, 9.9822], zoom: 15, pitch: 60, bearing: -62 }
      : { center: [76.2812, 9.9806], zoom: 15.6, pitch: 63, bearing: -58 }
    setWorkerUrl(new URL('/maplibre/worker.mjs', location.href).href)
    this.basePixels = Math.min(devicePixelRatio || 1, this.mobile ? 1.75 : 1.5)
    this.map = new MapView({
      container,
      style: { version: 8, sources: {}, layers: [style.layers[0]] },
      ...this.view,
      minZoom: 11,
      maxZoom: 17.6,
      maxPitch: 68,
      dragRotate: { around: 'center', movement: 'linear' },
      pixelRatio: this.basePixels,
      attributionControl: false,
      maxBounds: [[76.05, 9.78], [76.56, 10.27]],
      canvasContextAttributes: { antialias: this.basePixels < 1.5 },
      fadeDuration: 0
    })
    this.labels = new Labels({ tags, tip, stations, onPick: id => this.select({ kind: 'station', id }) })
    this.scene.after = () => this.labels.draw(this)
    this.#listen()
    this.#boot().catch(error => this.#fail(error))
  }

  subscribe = listener => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  getSnapshot = () => this.#snapshot

  async #boot() {
    const { signal } = this.#abort
    const [source] = await Promise.all([
      getJson(TILES).catch(error => { throw Object.assign(error, { offline: true }) }),
      new Promise((done, stop) => {
        if (this.map.isStyleLoaded()) done()
        else this.map.once('style.load', done)
        setTimeout(() => stop(new Error('The 3D view did not start')), 20000)
      }),
      this.#loadTrains()
    ])
    if (signal.aborted) return
    this.map.addSource('openmaptiles', { ...style.sources.openmaptiles, tiles: source.tiles })
    for (const layer of style.layers.slice(1)) this.map.addLayer(layer)
    this.scene.city.start(source.tiles[0])
    this.booted = true
    this.#paint(true)
    this.home()
    this.map.addLayer(this.scene)
    this.started = performance.now()
    this.before = this.started
    this.loop = requestAnimationFrame(this.#tick)
  }

  async #loadTrains() {
    const { day } = kochiClock(Date.now())
    try {
      await this.table.ensure(day)
    } catch (error) {
      console.warn('timetable:', error.message)
      clearTimeout(this.retry)
      this.retry = setTimeout(() => {
        if (!this.#abort.signal.aborted) this.#loadTrains().then(() => { if (!this.table.failed) this.home() })
      }, 4000)
    }
  }

  #fail(error) {
    if (this.#abort.signal.aborted) return
    console.error(error)
    this.onFail(error)
  }

  #listen() {
    const { map } = this
    const { signal } = this.#abort
    this.pressed = new Set()
    addEventListener('pointerdown', e => this.pressed.add(e.pointerId), { signal, capture: true })
    for (const name of ['pointerup', 'pointercancel']) addEventListener(name, e => this.pressed.delete(e.pointerId), { signal, capture: true })
    addEventListener('blur', () => this.pressed.clear(), { signal })
    for (const name of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) {
      map.on(name, ({ originalEvent: by }) => {
        if (!by) return
        clearTimeout(this.soon)
        const slide = name === 'dragstart' && !(by.touches?.length > 1)
        if (slide) this.held = null
        else if (this.follow && this.selected?.kind === 'train') this.held = this.follow
        this.follow = null
      })
    }
    map.on('moveend', () => {
      if (!this.held) return
      this.#followSoon(this.held, 200)
      this.held = null
    })
    map.on('click', e => {
      const hit = this.labels.pick(this.scene, e.point, this.mobile ? 40 : 30)
      if (hit) this.select(hit)
      else this.close()
    })
    map.on('mousemove', e => {
      const hit = this.labels.pick(this.scene, e.point, 30)
      this.hovered = hit?.kind === 'train' ? hit.key : null
      map.getCanvas().style.cursor = hit ? 'pointer' : ''
    })
    map.on('webglcontextlost', () => this.#fail(new Error('The graphics card stopped')))
  }

  #padding() {
    return innerWidth < 600 ? { ...NONE, bottom: 480, top: 80 } : { ...NONE, right: 300, bottom: 60 }
  }

  #move(to, ms = 1300) {
    this.map.easeTo({ duration: this.reduced ? 0 : ms, ...to })
    return this.reduced ? 0 : ms
  }

  home(ms = 0) {
    const middle = this.track.metresAt(this.table.km.get(HOME))
    const trains = this.table.running(Date.now())
      .map(t => ({ t, d: Math.abs(this.track.metresAt(t.km) - middle) }))
      .sort((a, b) => a.d - b.d)
    const best = trains.find(x => !x.t.stopped && x.d < 2600) ?? trains[0]
    const shift = this.mobile ? [-150, 60] : [-190, 40]
    this.follow = null
    const to = { ...this.view, padding: NONE }
    if (ms && this.flat) to.pitch = 0
    if (best) {
      const p = this.track.sample(this.track.metresAt(best.t.km))
      to.center = toLonLat(p.x + shift[0], p.y + shift[1])
    }
    const wait = this.#move(to, ms)
    this.wide = false
    if (best) this.#followSoon({ key: best.t.key, shift }, wait)
  }

  #followSoon(follow, wait) {
    clearTimeout(this.soon)
    const selected = this.selected
    this.soon = setTimeout(() => { if (this.selected === selected && !this.wide) this.follow = follow }, wait)
  }

  get flat() {
    return this.map.getPitch() < FLAT
  }

  showLine() {
    this.close()
    this.wide = true
    const phone = innerWidth < 600
    const flat = this.flat
    const to = phone
      ? { center: [76.316, 10.03], zoom: 11.2, pitch: 38, bearing: -4, padding: { ...NONE, top: 130, bottom: 110 } }
      : { center: [76.318, 10.008], zoom: 11.95, pitch: 46, bearing: -38, padding: { ...NONE, bottom: 90 } }
    this.#move(flat ? { ...to, pitch: 0, zoom: to.zoom - (phone ? 0.15 : 0.3), padding: { ...to.padding, top: phone ? 130 : 70 } } : to, 1800)
    this.#publish()
  }

  toggleLine = () => {
    if (this.wide) {
      this.close()
      this.home(1600)
      this.#publish()
    } else this.showLine()
  }

  select = what => {
    const target = what.kind === 'train'
      ? this.scene.metro.trains.find(t => t.key === what.key)
      : this.scene.metro.stops.find(s => s.id === what.id)
    if (!target) return
    this.selected = what
    this.follow = null
    const pitch = this.wide && !this.flat ? 58 : this.map.getPitch()
    this.wide = false
    const train = what.kind === 'train'
    const wait = this.#move({
      center: toLonLat(target.x, target.y),
      zoom: Math.max(this.map.getZoom(), train ? 16.1 : 15.6),
      pitch,
      padding: this.#padding()
    })
    if (train) this.#followSoon({ key: what.key }, wait)
    this.#publish()
  }

  close = () => {
    this.selected = this.follow = null
    this.#publish()
  }

  #ease(to, ms, centred) {
    const { follow } = this
    this.follow = null
    const wait = this.#move(to, ms)
    if (follow) this.#followSoon(centred ? { key: follow.key } : follow, wait)
  }

  zoom = step => {
    this.#ease({ zoom: clamp(this.map.getZoom() + step, 11, 17.6) }, 350, true)
  }

  toggleTop = () => {
    this.#ease({ pitch: this.flat ? TILTED : 0 }, 900)
  }

  north = () => {
    this.#ease({ bearing: 0 }, 600)
  }

  turn = (across, up) => {
    const { map } = this
    map.jumpTo({ bearing: map.getBearing() - across, pitch: clamp(map.getPitch() + up, 0, 68) })
  }

  #tilt() {
    const pitch = this.map.getPitch()
    const bearing = this.map.getBearing()
    const print = `${pitch.toFixed(1)} ${bearing.toFixed(1)}`
    if (print === this.tilted) return
    this.tilted = print
    const { style: css } = document.documentElement
    css.setProperty('--turn', `${(-bearing).toFixed(1)}deg`)
    css.setProperty('--tilt', `${(pitch * 0.6).toFixed(1)}deg`)
    css.setProperty('--sky', smooth(20, 50, pitch).toFixed(2))
  }

  setWeather({ rain = 0, cloud = 0 }) {
    this.sky.goal = { rain, cloud }
  }

  fps = () => {
    const f = this.#frames
    return f.length < 2 ? 0 : (f.length - 1) * 1000 / (f[f.length - 1] - f[0])
  }

  #paint(force) {
    const at = sun(Date.now())
    const print = [Math.round(at.altitude * 6), Math.round(at.x * 40), this.sky.rain.toFixed(2), this.sky.cloud.toFixed(2)].join()
    if (!force && print === this.#painted) return
    this.#painted = print
    const p = palette(at.altitude, this.sky.rain, this.sky.cloud)
    this.scene.paint(p, at)
    for (const [layer, name] of Object.entries(colours)) {
      const { type } = style.layers.find(l => l.id === layer)
      this.map.setPaintProperty(layer, `${type}-color`, css(p[name]))
    }
    const root = document.documentElement
    root.style.setProperty('--haze', css(p.haze))
    root.style.setProperty('--top', css(p.top))
    root.dataset.night = at.altitude < 1 ? 'yes' : 'no'
  }

  #weather(dt) {
    const { sky } = this
    const k = this.reduced ? 1 : 1 - Math.exp(-dt * 2.2)
    for (const key of ['rain', 'cloud']) {
      const goal = sky.goal[key]
      sky[key] = Math.abs(goal - sky[key]) < 0.004 ? goal : lerp(sky[key], goal, k)
    }
  }

  #tick = t => {
    if (this.#abort.signal.aborted) return
    this.loop = requestAnimationFrame(this.#tick)
    const gap = t - this.before
    this.before = t
    if (gap > 1000) this.#frames.length = 0
    this.#frames.push(t)
    while (this.#frames[0] < t - 2000) this.#frames.shift()
    this.#weather(Math.min(0.1, gap / 1000))
    this.scene.running = this.table.running(Date.now())
    this.#paint()
    if (this.follow) {
      const { key, shift = [0, 0] } = this.follow
      const train = this.scene.metro.trains.find(x => x.key === key)
      if (train) {
        const [lon, lat] = toLonLat(train.x + shift[0], train.y + shift[1])
        const { lng, lat: now } = this.map.getCenter()
        const k = 1 - Math.exp(-Math.min(gap, 200) / 140)
        this.map.jumpTo({ center: [lerp(lng, lon, k), lerp(now, lat, k)] })
      } else this.follow = null
    }
    this.#tilt()
    if (!(t - this.slow < 200)) {
      this.slow = t
      this.#publish()
      this.#tune(t)
      const { day } = kochiClock(Date.now())
      if (!this.table.has(day + 1) && !this.table.failed) this.#loadTrains()
    }
    this.map.triggerRepaint()
  }

  #tune(t) {
    if (!this.#snapshot.ready || document.hidden || this.#frames.length < 8 || t - this.#frames[0] < 1500) return
    this.checked ??= t + 1500
    if (this.pressed.size || this.map.isMoving()) return
    if (t < this.checked || this.fps() >= LEVELS[this.level].below) return
    this.level++
    this.checked = t + 3500
    const level = LEVELS[this.level]
    this.map.setPixelRatio(this.basePixels * level.pixels)
    this.scene.shadowEvery = level.shadows
    this.scene.trees = level.trees
    document.documentElement.dataset.blur = level.blur ? 'yes' : 'no'
  }

  #trainPanel() {
    const t = this.scene.metro.trains.find(x => x.key === this.selected.key)
    if (!t) return null
    const { stops } = t.trip
    const from = t.stopped ? t.index : t.next
    const rest = stops.slice(from)
    const room = innerWidth < 600 ? 4 : 6
    const some = rest.length > room ? [...rest.slice(0, room - 1), rest.at(-1)] : rest
    return {
      kind: 'train',
      key: t.key,
      station: stops[from].id,
      to: stops.at(-1).id,
      stopped: t.stopped,
      ending: t.stopped && from === stops.length - 1,
      time: clockText(t.stopped ? stops[from].depart : stops[from].arrive),
      left: Math.max(0, Math.round((stops[from].arrive - t.time) / 5) * 5),
      gap: rest.length > room,
      stops: some.map(s => ({ id: s.id, time: clockText(s.arrive) }))
    }
  }

  #publish() {
    const now = Date.now()
    const { day, seconds, weekday } = kochiClock(now)
    let panel = this.selected
    if (panel?.kind === 'train') {
      panel = this.#trainPanel()
      if (!panel) this.selected = null
    }
    const count = this.scene.running?.length ?? 0
    const first = count ? null : this.table.firstAfter(now)
    const { progress } = this.scene.city
    const next = {
      ready: Boolean(this.booted && (progress >= 1 || performance.now() - this.started > 9000 || this.#snapshot?.ready)),
      progress: Math.round(progress * 100),
      now: Math.floor(now / 1000),
      clock: clockText(seconds),
      weekday: WEEKDAYS[weekday],
      count,
      first: first && clockText(kochiClock(first).seconds),
      trouble: this.table.failed && !this.table.has(day),
      wide: Boolean(this.wide),
      top: this.flat,
      panel
    }
    const print = JSON.stringify(next)
    if (print === this.#print) return
    this.#print = print
    this.#snapshot = next
    for (const listener of this.#listeners) listener()
  }

  destroy() {
    this.#abort.abort()
    cancelAnimationFrame(this.loop)
    clearTimeout(this.soon)
    clearTimeout(this.retry)
    this.#listeners.clear()
    this.labels.dispose()
    this.scene.dispose()
    this.map.remove()
  }
}
