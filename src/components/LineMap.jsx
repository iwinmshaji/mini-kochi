'use client'

import { useMemo } from 'react'
import { Track } from '@/engine/geo'

const EDGE = 900
const SIDES = { MACE: 'west two', ERSH: 'south two', KVTR: 'north', EMKM: 'south near', VYTA: 'east', THYK: 'west low', PETT: 'west', VAKK: 'south', SNJN: 'north', TPHT: 'east' }

function layout(stations, line) {
  const track = new Track(line.points, line.km)
  const place = km => track.sample(track.metresAt(km))
  const xs = track.points.map(p => p[0])
  const ys = track.points.map(p => p[1])
  const left = Math.min(...xs) - EDGE
  const top = Math.max(...ys) + EDGE
  const width = Math.max(...xs) + EDGE - left
  const height = top - Math.min(...ys) + EDGE
  const at = km => {
    const p = place(km)
    return { x: p.x - left, y: top - p.y }
  }
  return {
    at,
    width,
    height,
    path: 'M' + track.points.filter((_, i, all) => i % 6 === 0 || i === all.length - 1).map(([x, y]) => `${Math.round(x - left)} ${Math.round(top - y)}`).join('L'),
    stops: stations.map(s => {
      const p = at(s.km)
      return { ...s, left: p.x / width * 100, top: p.y / height * 100 }
    })
  }
}

export default function LineMap({ stations, line, trains, chosen, onChoose }) {
  const map = useMemo(() => layout(stations, line), [stations, line])
  return (
    <div className="linemap" style={{ aspectRatio: `${map.width} / ${map.height}` }}>
      <svg viewBox={`0 0 ${Math.round(map.width)} ${Math.round(map.height)}`} aria-hidden="true">
        <path className="road" d={map.path} />
        <path className="rail2d" d={map.path} />
        {map.stops.map(s => <circle key={s.id} className="dot" cx={s.left * map.width / 100} cy={s.top * map.height / 100} r="95" />)}
        {trains.map(t => {
          const p = map.at(t.km)
          return <circle key={t.key} className="train2d" r="150" style={{ transform: `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px)` }} />
        })}
      </svg>
      {map.stops.map((s, i) => (
        <button
          type="button" key={s.id} className={`stop ${SIDES[s.id] ?? (i % 2 ? 'west' : 'east')}`} aria-pressed={s.id === chosen}
          style={{ left: `${s.left}%`, top: `${s.top}%` }} onClick={() => onChoose(s.id)}
        >{s.name}</button>
      ))}
    </div>
  )
}
