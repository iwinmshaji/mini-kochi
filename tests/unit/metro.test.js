import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { trainPosition } from '@/lib/motion'
import { fromKochi, dateToDay, kochiClock } from '@/lib/time'
import { Timetable } from '@/lib/timetable'
import { database } from '@/server/db'
import { getLine, getNextTrains, getStations, getTimetable } from '@/server/metro'
import { rawTrips, seconds, stopTimes } from './feed.js'

const at = (date, time) => fromKochi(dateToDay(date), seconds(time))
const text = s => new Date(s * 1000).toLocaleString('sv', { timeZone: 'Asia/Kolkata' })
let table

beforeAll(async () => {
  table = new Timetable(await getStations(), getTimetable)
  await Promise.all(['2026-12-28', '2026-12-30', '2027-01-02', '2027-01-03'].map(d => table.ensure(dateToDay(d))))
})
afterAll(async () => (await database()).close())

describe('database', () => {
  it('holds the whole line', async () => {
    const stations = await getStations()
    expect(stations).toHaveLength(25)
    expect(stations[0]).toMatchObject({ id: 'ALVA', name: 'Aluva', ml: 'ആലുവ' })
    expect((await getLine()).points).toHaveLength(469)
  })
  it('uses the Sunday pattern only on Sunday', async () => {
    const services = await Promise.all(['2026-12-28', '2026-12-30', '2027-01-02', '2027-01-03'].map(async d => (await getTimetable(d)).service))
    expect(services).toEqual(['WK', 'WK', 'WK', 'WE'])
  })
})

describe('against the original timetable file', () => {
  it('every train is exactly at its station at every listed time', () => {
    const raw = rawTrips()
    const trips = new Map([...table.trips(dateToDay('2026-12-30')), ...table.trips(dateToDay('2027-01-03'))].map(t => [t.id, t]))
    expect(trips.size).toBe(raw.size)
    const rows = stopTimes()
    let wrong = 0
    for (const r of rows) {
      const km = table.km.get(r.stop_id)
      for (const t of [r.arrival_time, r.departure_time]) {
        const p = trainPosition(trips.get(r.trip_id), seconds(t))
        if (!p?.stopped || p.km !== km) wrong++
      }
    }
    expect(rows).toHaveLength(10726)
    expect(wrong).toBe(0)
  })
})

describe('trains on the map', () => {
  it('keeps trains running after midnight', () => {
    const late = table.running(at('2026-12-31', '00:02:00'))
    expect(late.length).toBeGreaterThan(0)
    expect(late.every(t => t.time > 86400 && t.key.startsWith(`${dateToDay('2026-12-30')}:`))).toBe(true)
  })
  it('is empty in the middle of the night and knows the first train', () => {
    const night = at('2026-12-30', '03:00:00')
    expect(table.running(night)).toEqual([])
    expect(kochiClock(table.firstAfter(night)).seconds).toBe(5 * 3600)
  })
  it('counts the same trains in the time bar as on the map', () => {
    const day = dateToDay('2026-12-30')
    const bars = table.density(day, 96)
    bars.forEach((n, i) => expect(n).toBe(table.running(fromKochi(day, (i + 0.5) * 900)).length))
  })
  it('keeps the trip details when loading fails, and tries again', async () => {
    let calls = 0
    const t = new Timetable(await getStations(), async d => { if (calls++ < 3) throw new Error('offline'); return getTimetable(d) })
    await expect(t.ensure(5)).rejects.toThrow('offline')
    expect(t.failed).toBe(true)
    await t.ensure(5)
    expect(t.has(5) && !t.failed).toBe(true)
  })
})

const slow = (station, ms, direction) => {
  const rows = stopTimes()
  const trips = rawTrips()
  const last = new Map(rows.map(r => [r.trip_id, r.stop_id]))
  const out = []
  const { day } = kochiClock(ms)
  for (const d of [day - 1, day, day + 1]) {
    const service = (d + 4) % 7 === 0 ? 'WE' : 'WK'
    for (const r of rows) {
      const t = trips.get(r.trip_id)
      const leaves = fromKochi(d, seconds(r.departure_time))
      if (r.stop_id === station && t.service_id === service && +t.direction_id === direction && last.get(r.trip_id) !== station && leaves >= ms) out.push(leaves / 1000)
    }
  }
  return out.sort((a, b) => a - b).slice(0, 6)
}

describe('next trains', () => {
  it.each([
    ['start of the day', '2026-12-30', '04:30:00'],
    ['midday', '2026-12-30', '12:00:00'],
    ['just before midnight', '2026-12-30', '23:55:00'],
    ['after the last train', '2026-12-31', '01:00:00'],
    ['Saturday night into Sunday', '2027-01-02', '23:59:00'],
    ['Sunday night into Monday', '2027-01-03', '23:50:00']
  ])('match the original file at %s', async (_, date, time) => {
    for (const station of ['ALVA', 'MGRD', 'MUTT', 'TPHT']) {
      const got = await getNextTrains(station, at(date, time) / 1000)
      for (const dir of [0, 1]) expect(got[dir].map(x => x.leaves)).toEqual(slow(station, at(date, time), dir))
    }
  })
  it('shows only one direction at the ends of the line', async () => {
    const [down, up] = await getNextTrains('ALVA', at('2026-12-30', '12:00:00') / 1000)
    expect([down.length > 0, up.length]).toEqual([true, 0])
  })
  it('waits for the first Sunday train after Saturday service ends', async () => {
    const [down] = await getNextTrains('ALVA', at('2027-01-03', '02:00:00') / 1000)
    expect(text(down[0].leaves)).toBe('2027-01-03 07:30:00')
  })
})
