'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Dock from './Dock'
import Fallback from './Fallback'
import Panel from './Panel'
import Plate from './Plate'
import Weather from './Weather'

const idle = () => () => {}
const nothing = () => null

export default function City({ stations, line }) {
  const map = useRef(null)
  const tags = useRef(null)
  const tip = useRef(null)
  const [engine, setEngine] = useState(null)
  const [failed, setFailed] = useState(null)
  const state = useSyncExternalStore(engine?.subscribe ?? idle, engine?.getSnapshot ?? nothing, nothing)
  const names = useMemo(() => new Map(stations.map(s => [s.id, s])), [stations])

  useEffect(() => {
    if (failed) return
    let made = null
    let gone = false
    import('@/engine/engine').then(({ Engine }) => {
      if (gone) return
      made = new Engine({
        map: map.current,
        tags: tags.current,
        tip: tip.current,
        stations,
        line,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        onFail: error => setFailed({ offline: Boolean(error.offline) })
      })
      window.kochi = made
      setEngine(made)
    }).catch(error => {
      console.error(error)
      if (!gone) setFailed({ offline: !navigator.onLine })
    })
    return () => {
      gone = true
      made?.destroy()
      setEngine(null)
    }
  }, [stations, line, failed])

  const onWeather = useCallback(w => engine?.setWeather(w), [engine])
  const onRetry = useCallback(() => setFailed(null), [])
  if (failed) return <Fallback stations={stations} line={line} offline={failed.offline} onRetry={onRetry} />
  const ready = state?.ready

  return (
    <>
      <main id="map" ref={map} aria-label="3D map of Kochi with metro trains" />
      <div className="haze" aria-hidden="true" />
      <div className="blur far" aria-hidden="true" />
      <div className="blur near" aria-hidden="true" />
      <div id="tags" ref={tags} />
      <div id="tip" ref={tip} hidden />
      <header data-block>
        <Plate as="h1" ml="മിനി കൊച്ചി" hi="मिनी कोच्चि" en="Mini Kochi" />
        <nav className="card">
          <button type="button" aria-pressed={Boolean(state?.wide)} onClick={engine?.toggleLine}>Whole line</button>
          <Link href="/about">About</Link>
        </nav>
      </header>
      <Weather onWeather={onWeather} />
      {ready && state.panel && <Panel panel={state.panel} now={state.now} names={names} onClose={engine.close} />}
      {ready && <Dock engine={engine} state={state} />}
      <footer>Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning. Contains data provided by Kochi Metro Rail Limited.</footer>
      <div id="loading" className={ready ? 'gone' : ''} role="status" aria-hidden={ready ? true : undefined}>
        <div>
          <Plate ml="മിനി കൊച്ചി" hi="मिनी कोच्चि" en="Mini Kochi" />
          <div className="rail"><i style={{ width: `${state?.progress ?? 0}%` }} /></div>
          <p>Building the city</p>
        </div>
      </div>
      <noscript><p className="noscript">Mini Kochi needs JavaScript to draw the city.</p></noscript>
    </>
  )
}
