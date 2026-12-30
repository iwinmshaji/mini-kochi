'use client'

import { useEffect, useState } from 'react'
import { clockText, kochiClock, waitText } from '@/lib/time'

const SHOWN = 3

function useNextTrains(id, now) {
  const [reply, setReply] = useState(null)
  const [error, setError] = useState(0)
  const covers = reply && now >= reply.at - 1 && reply.directions.every(l => !l.length || l.filter(t => t.leaves >= now).length >= SHOWN)
  const wanted = covers ? null : Math.floor(now / 5) * 5

  useEffect(() => {
    if (wanted === null) return
    const stop = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/stations/${id}/next?at=${wanted}`, { signal: stop.signal })
        if (!r.ok) throw new Error(r.status)
        setReply(await r.json())
        setError(0)
      } catch {
        if (!stop.signal.aborted) setError(n => n + 1)
      }
    }, error ? 3000 : 60)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [id, wanted, error])

  return { reply, error: error > 0 }
}

export default function StationTrains({ id, now, names }) {
  const { reply, error } = useNextTrains(id, now)
  const ends = [...names.keys()]
  const goals = [ends.at(-1), ends[0]]
  if (!reply) return <><h2>Next trains</h2><p className="lead">{error ? 'Train times could not load. Trying again.' : 'Looking up trains'}</p></>
  return (
    <>
      <h2>Next trains</h2>
      {reply.directions.map((list, direction) => {
        const goal = goals[direction]
        if (goal === id) return null
        const trains = list.filter(t => t.leaves >= now).slice(0, SHOWN)
        return (
          <section className="way" key={goal}>
            <h3>Towards {names.get(goal).name}</h3>
            <ul>
              {trains.map(t => (
                <li key={t.trip + t.leaves}>
                  <time>{clockText(kochiClock(t.leaves * 1000).seconds)}</time>
                  <span>{t.to !== goal && `only to ${names.get(t.to).name}`}</span>
                  <b>{waitText(t.leaves - now)}</b>
                </li>
              ))}
              {!trains.length && <li>No more trains</li>}
            </ul>
          </section>
        )
      })}
    </>
  )
}
