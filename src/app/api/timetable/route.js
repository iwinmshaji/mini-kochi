import { dateToDay, dayToDate, kochiClock } from '@/lib/time'
import { getTimetable } from '@/server/metro'
import { guard, json } from '@/server/reply'

export const GET = guard(async request => {
  const date = new URL(request.url).searchParams.get('date') ?? dayToDate(kochiClock(Date.now()).day)
  const day = dateToDay(date)
  if (day === null) return json({ error: 'date must look like 2026-12-30' }, { status: 400 })
  return json(await getTimetable(date), { cache: 'public, max-age=3600' })
})
