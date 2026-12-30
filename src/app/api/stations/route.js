import { connection } from 'next/server'
import { getLine, getStations } from '@/server/metro'
import { guard, json } from '@/server/reply'

export const GET = guard(async () => {
  await connection()
  const [stations, line] = await Promise.all([getStations(), getLine()])
  return json({ stations, line }, { cache: 'public, max-age=3600' })
})
