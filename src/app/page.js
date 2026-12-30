import { connection } from 'next/server'
import City from '@/components/City'
import { getLine, getStations } from '@/server/metro'

export default async function Page() {
  await connection()
  const [stations, line] = await Promise.all([getStations(), getLine()])
  return <City stations={stations} line={line} />
}
