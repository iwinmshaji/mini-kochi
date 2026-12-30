import { getNextTrains, getStations } from '@/server/metro'
import { guard, json } from '@/server/reply'

const FROM = Date.UTC(2000, 0, 1) / 1000
const TO = Date.UTC(2100, 0, 1) / 1000

export const GET = guard(async (request, { params }) => {
  const { id } = await params
  const text = new URL(request.url).searchParams.get('at')
  const at = text === null ? Date.now() / 1000 : /^\d{9,10}(\.\d+)?$/.test(text) ? Number(text) : NaN
  if (!(at >= FROM && at <= TO)) return json({ error: 'at must be a time in seconds since 1970' }, { status: 400 })
  const station = (await getStations()).find(s => s.id === id)
  if (!station) return json({ error: 'No such station' }, { status: 404 })
  return json({ station: station.id, at, directions: await getNextTrains(id, at) })
})
