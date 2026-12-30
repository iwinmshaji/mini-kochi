import { query } from './db.js'

const cached = new Map()
function once(key, work) {
  if (!cached.has(key)) {
    cached.set(key, work().catch(error => {
      cached.delete(key)
      throw error
    }))
  }
  return cached.get(key)
}

export const getStations = () => once('stations', () => query(
  'select id, name, name_ml as ml, name_hi as hi, lon, lat, km from stations order by place'
))

export const getLine = () => once('line', async () => {
  const rows = await query('select lon, lat, km from line_points order by place')
  return { points: rows.map(r => [r.lon, r.lat]), km: rows.at(-1).km }
})

export const getServiceOn = date => once(`service ${new Date(`${date}T00:00:00Z`).getUTCDay()}`, async () => {
  const [row] = await query('select id from services where days[extract(isodow from $1::date)::int]', [date])
  return row.id
})

export async function getTimetable(date) {
  const service = await getServiceOn(date)
  const body = await once(`trips ${service}`, async () => {
    const stations = (await getStations()).map(s => s.id)
    const rows = await query(`
      select t.id, t.direction,
             array_agg(s.place order by c.place) as at,
             array_agg(c.arrive order by c.place) as arrive,
             array_agg(c.depart order by c.place) as depart
        from trips t
        join stop_times c on c.trip_id = t.id
        join stations s on s.id = c.station_id
       where t.service_id = $1
       group by t.id, t.direction
       order by min(c.depart), t.id`, [service])
    return {
      service,
      stations,
      trips: rows.map(r => [r.id, r.direction, r.at.flatMap((p, i) => [p, r.arrive[i], r.depart[i]])])
    }
  })
  return { date, ...body }
}

export async function getNextTrains(station, at, limit = 6) {
  const rows = await query(`
    with days as (
      select s.id as service_id,
             extract(epoch from (day::timestamp at time zone 'Asia/Kolkata'))::double precision as midnight
        from generate_series(-1, 1) as g(step)
        cross join lateral (select (to_timestamp($2) at time zone 'Asia/Kolkata')::date + step as day) d
        join services s on s.days[extract(isodow from day)::int]
    ), calls as (
      select t.id as trip, t.direction, days.midnight + c.depart as leaves, goal.station_id as "to",
             row_number() over (partition by t.direction order by days.midnight + c.depart, t.id) as rank
        from days
        join trips t on t.service_id = days.service_id
        join stop_times c on c.trip_id = t.id and c.station_id = $1
        join lateral (
          select station_id, place from stop_times where trip_id = t.id order by place desc limit 1
        ) goal on goal.place > c.place
       where days.midnight + c.depart >= $2
    )
    select trip, direction, leaves, "to" from calls where rank <= $3 order by direction, rank`, [station, at, limit])
  const out = [[], []]
  for (const { trip, direction, leaves, to } of rows) out[direction].push({ trip, leaves: Number(leaves), to })
  return out
}
