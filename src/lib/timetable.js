import { DAY, dayToDate, fromKochi, kochiClock } from './time.js'
import { trainPosition } from './motion.js'

export function unpack({ stations, trips }, km) {
  return trips.map(([id, direction, flat]) => {
    const stops = []
    for (let i = 0; i < flat.length; i += 3) {
      const station = stations[flat[i]]
      stops.push({ id: station, arrive: flat[i + 1], depart: flat[i + 2], km: km.get(station) })
    }
    return { id, direction, stops }
  })
}

export class Timetable {
  #days = new Map()
  #loading = new Map()
  #patterns = new Map()

  constructor(stations, load) {
    this.stations = new Map(stations.map(s => [s.id, s]))
    this.km = new Map(stations.map(s => [s.id, s.km]))
    this.load = load
    this.failed = false
  }

  trips(day) {
    return this.#days.get(day)
  }

  has(day) {
    return this.#days.has(day)
  }

  ensure(day) {
    return Promise.all([day - 1, day, day + 1].map(d => this.#fetch(d)))
  }

  #fetch(day) {
    if (this.#days.has(day)) return null
    if (!this.#loading.has(day)) {
      const work = this.load(dayToDate(day)).then(raw => {
        if (!this.#patterns.has(raw.service)) this.#patterns.set(raw.service, unpack(raw, this.km))
        this.#days.set(day, this.#patterns.get(raw.service))
        this.failed = false
      }).catch(error => {
        this.failed = true
        throw error
      }).finally(() => this.#loading.delete(day))
      this.#loading.set(day, work)
    }
    return this.#loading.get(day)
  }

  running(ms) {
    const { day, seconds } = kochiClock(ms)
    const out = []
    for (const back of [0, 1]) {
      const time = seconds + back * DAY
      for (const trip of this.#days.get(day - back) ?? []) {
        const position = trainPosition(trip, time)
        if (position) out.push({ key: `${day - back}:${trip.id}`, trip, time, ...position })
      }
    }
    return out
  }

  firstAfter(ms) {
    const { day } = kochiClock(ms)
    let best = Infinity
    for (const d of [day, day + 1]) {
      for (const t of this.#days.get(d) ?? []) {
        const at = fromKochi(d, t.stops[0].depart)
        if (at > ms && at < best) best = at
      }
    }
    return best === Infinity ? null : best
  }

  density(day, slots) {
    const out = new Array(slots).fill(0)
    for (const back of [0, 1]) {
      for (const { stops } of this.#days.get(day - back) ?? []) {
        const from = (stops[0].arrive - back * DAY) / DAY * slots - 0.5
        const to = (stops[stops.length - 1].depart - back * DAY) / DAY * slots - 0.5
        for (let i = Math.max(0, Math.ceil(from)); i <= Math.min(slots - 1, Math.floor(to)); i++) out[i]++
      }
    }
    return out
  }
}
