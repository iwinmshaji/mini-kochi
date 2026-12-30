import { readFileSync } from 'node:fs'
import { trainPosition } from '../src/lib/motion.js'

const base = process.argv[2] ?? 'http://127.0.0.1:3000'
const [head, ...lines] = readFileSync('data/raw/gtfs/stop_times.txt', 'utf8').trim().split(/\r?\n/)
const keys = head.replace(/^\uFEFF/, '').split(',')
const rows = lines.map(l => Object.fromEntries(l.split(',').map((v, i) => [keys[i], v])))
const seconds = t => t.split(':').reduce((s, v) => s * 60 + Number(v), 0)
const text = s => [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':')
const get = async path => (await fetch(base + path)).json()

const { stations } = await get('/api/stations')
const place = new Map(stations.map(s => [s.id, s]))
const trips = new Map()
for (const date of ['2026-12-30', '2027-01-03']) {
  const t = await get(`/api/timetable?date=${date}`)
  for (const [id, , flat] of t.trips) {
    const stops = []
    for (let i = 0; i < flat.length; i += 3) stops.push({ id: t.stations[flat[i]], arrive: flat[i + 1], depart: flat[i + 2], km: place.get(t.stations[flat[i]]).km })
    trips.set(id, { stops })
  }
}

function arrival(trip, km) {
  const { stops } = trip
  const up = stops.at(-1).km > stops[0].km
  let lo = stops[0].arrive
  let hi = stops.at(-1).depart
  while (hi - lo > 0.001) {
    const mid = (lo + hi) / 2
    const at = trainPosition(trip, mid).km
    if (up ? at >= km : at <= km) hi = mid
    else lo = mid
  }
  return Math.round(hi)
}

const pick = [['WK_1', 'TPHT'], ['WK_120', 'EDAP'], ['WK_166', 'MGRD'], ['WK_201', 'VYTA'], ['WE_10', 'KALR'], ['WE_186', 'MACE'], ['WE_1', 'MUTT']]
const late = rows.reduce((a, b) => seconds(b.arrival_time) > seconds(a.arrival_time) ? b : a)
pick.push([late.trip_id, late.stop_id])
console.table(pick.map(([trip, stop]) => {
  const row = rows.find(r => r.trip_id === trip && r.stop_id === stop)
  if (!row) return { trip, station: `${stop} is not on this trip` }
  const ours = arrival(trips.get(trip), place.get(stop).km)
  return { trip, station: place.get(stop).name, 'original file': row.arrival_time.padStart(8, '0'), 'our train arrives': text(ours), 'difference (s)': ours - seconds(row.arrival_time) }
}))
const off = rows.map(r => Math.abs(arrival(trips.get(r.trip_id), place.get(r.stop_id).km) - seconds(r.arrival_time)))
console.log(`all ${rows.length} arrivals checked, biggest difference ${Math.max(...off)} s`)
process.exitCode = Math.max(...off) > 1 ? 1 : 0
