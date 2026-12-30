import { readFileSync } from 'node:fs'

const table = name => {
  const [head, ...rows] = readFileSync(new URL(`../../data/raw/gtfs/${name}.txt`, import.meta.url), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  const keys = head.split(',')
  return rows.map(r => Object.fromEntries(r.split(',').map((v, i) => [keys[i], v])))
}
export const seconds = t => t.split(':').reduce((s, v) => s * 60 + Number(v), 0)
export const stopTimes = () => table('stop_times')
export const rawTrips = () => new Map(table('trips').map(t => [t.trip_id, t]))
