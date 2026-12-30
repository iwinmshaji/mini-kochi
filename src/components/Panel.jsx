'use client'

import { useEffect } from 'react'
import Photo from './Photo'
import Plate from './Plate'
import StationTrains from './StationTrains'
import { waitText } from '@/lib/time'

function Train({ panel, names }) {
  const { stopped, ending, time, left } = panel
  const lead = ending ? 'Last stop, this train ends here' : stopped ? 'Standing at this station' : `Next station, arrives ${time}`
  return (
    <>
      <h2>Train to {names.get(panel.to).name}</h2>
      <p className="lead"><span>{lead}</span>{!ending && <b>{stopped ? `leaves ${time}` : waitText(left)}</b>}</p>
      <ol className="line">
        {panel.stops.map((s, i) => (
          <li key={s.id} className={i === 0 ? 'here' : panel.gap && i === panel.stops.length - 1 ? 'end' : undefined}>
            <span>{names.get(s.id).name}</span><time>{s.time}</time>
          </li>
        ))}
      </ol>
    </>
  )
}

export default function Panel({ panel, now, names, onClose }) {
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') onClose() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  const station = names.get(panel.kind === 'train' ? panel.station : panel.id)
  return (
    <section id="panel" className="card" data-block aria-label={panel.kind === 'train' ? 'Train' : `${station.name} station`}>
      <Plate ml={station.ml} hi={station.hi} en={station.name} />
      <button type="button" className="close" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
      </button>
      {panel.kind === 'station' && <Photo id={station.id} name={station.name} />}
      <div className="body">
        {panel.kind === 'train' ? <Train panel={panel} names={names} /> : <StationTrains key={station.id} id={station.id} now={now} names={names} />}
      </div>
    </section>
  )
}
