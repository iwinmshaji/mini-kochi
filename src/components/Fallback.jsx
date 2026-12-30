'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { TILES, getJson } from '@/engine/fetch'
import { clockText, kochiClock } from '@/lib/time'
import { Timetable } from '@/lib/timetable'
import LineMap from './LineMap'
import Photo from './Photo'
import Plate from './Plate'
import StationTrains from './StationTrains'

function useTrains(stations) {
  const table = useMemo(() => new Timetable(stations, date => getJson(`/api/timetable?date=${date}`)), [stations])
  const [state, setState] = useState(null)
  useEffect(() => {
    let gone = false
    let wait = 0
    const beat = () => {
      const now = Date.now()
      const { day } = kochiClock(now)
      if (!table.has(day + 1) && now > wait) {
        wait = now + 5000
        table.ensure(day).then(() => { if (!gone) beat() }, () => {})
      }
      setState({ now, trains: table.running(now), first: table.firstAfter(now), loaded: table.has(day), failed: table.failed })
    }
    beat()
    const timer = setInterval(beat, 1000)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [table])
  return state
}

export default function Fallback({ stations, line, offline, onRetry }) {
  const [chosen, setChosen] = useState('MGRD')
  const state = useTrains(stations)
  const names = useMemo(() => new Map(stations.map(s => [s.id, s])), [stations])
  const station = names.get(chosen) ?? stations[0]

  useEffect(() => {
    if (!offline) return
    let gone = false
    const timer = setInterval(async () => {
      try {
        const r = await fetch(TILES, { cache: 'no-store' })
        if (r.ok && !gone) onRetry()
      } catch {}
    }, 6000)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [offline, onRetry])

  const count = state?.trains.length
  const news = !state?.loaded ? state?.failed ? 'No train times. Retrying.' : 'Loading train times'
    : count ? `${count} train${count > 1 ? 's' : ''} running` : state.first ? `First train ${clockText(kochiClock(state.first).seconds)}` : 'No trains running'

  return (
    <main className="backup">
      <section className="about">
        <Plate ml="മിനി കൊച്ചി" hi="मिनी कोच्चि" en="Mini Kochi" />
        <h1>{offline ? 'The 3D city is out of reach' : 'This browser cannot draw the 3D city'}</h1>
        <p role="status">{offline ? 'The map server did not answer. The city opens by itself when it is back.' : 'Try another browser, or turn on graphics acceleration in its settings.'} Until then, follow the trains on this line map.</p>
        <p className="row"><button type="button" className="big" onClick={onRetry}>Try 3D again</button><Link href="/about">About</Link></p>
      </section>
      <section className="lines" aria-label="Line map">
        <p className="now2d"><strong>{state ? clockText(kochiClock(state.now).seconds) : '--:--'}</strong><span>{news}</span></p>
        <LineMap stations={stations} line={line} trains={state?.trains ?? []} chosen={station.id} onChoose={setChosen} />
      </section>
      <section className="board" aria-label={`${station.name} station`}>
        <Plate ml={station.ml} hi={station.hi} en={station.name} />
        <Photo id={station.id} name={station.name} />
        {state && <StationTrains key={station.id} id={station.id} now={Math.floor(state.now / 1000)} names={names} />}
      </section>
      <p className="notice">Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning. Contains data provided by Kochi Metro Rail Limited.</p>
    </main>
  )
}
