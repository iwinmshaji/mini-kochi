'use client'

import { useRef } from 'react'

export default function Camera({ engine, top }) {
  const hand = useRef(null)

  const down = e => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    hand.current = { x: e.clientX, y: e.clientY, far: 0 }
  }
  const move = e => {
    const h = hand.current
    if (!h?.x || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dx = e.clientX - h.x
    const dy = e.clientY - h.y
    h.far += Math.abs(dx) + Math.abs(dy)
    h.x = e.clientX
    h.y = e.clientY
    if (h.far > 4) engine.turn(dx * 0.8, -dy * 0.6)
  }
  const press = () => {
    if (!(hand.current?.far > 4)) engine.north()
    hand.current = null
  }

  return (
    <div className="camera" data-block role="group" aria-label="View">
      <button type="button" className="card wide" aria-pressed={top} onClick={engine.toggleTop}>Top view</button>
      <button
        type="button" className="card compass" aria-label="Turn north up" title="Drag to turn and tilt. Press for north up."
        onPointerDown={down} onPointerMove={move} onClick={press}
      >
        <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="M12 2.5l4 9.5H8z" fill="#e5392f" /><path d="M12 21.5l4-9.5H8z" fill="currentColor" opacity=".45" /></svg>
      </button>
      <div className="card zoom">
        <button type="button" aria-label="Zoom out" onClick={() => engine.zoom(-1)}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 10h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg></button>
        <button type="button" aria-label="Zoom in" onClick={() => engine.zoom(1)}><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 10h14M10 3v14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg></button>
      </div>
    </div>
  )
}
