import { connection } from 'next/server'
import { guard, json } from '@/server/reply'
import { getWeather } from '@/server/weather'

export const GET = guard(async () => {
  await connection()
  return json(await getWeather(), { cache: 'public, max-age=60' })
})
