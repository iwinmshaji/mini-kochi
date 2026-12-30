'use client'

import { useEffect, useRef, useState } from 'react'

export default function Credits() {
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return
    const key = e => { if (e.key === 'Escape') setOpen(false) }
    const press = e => { if (!box.current.contains(e.target)) setOpen(false) }
    addEventListener('keydown', key)
    addEventListener('pointerdown', press)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('pointerdown', press)
    }
  }, [open])

  return (
    <footer ref={box} data-block>
      {open && (
        <div id="credits" className="card">
          <p>Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning.</p>
          <p>Contains data provided by Kochi Metro Rail Limited</p>
          <p>Map: <a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>
          <p><a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a></p>
        </div>
      )}
      <button type="button" className="info card" aria-label="Credits" aria-expanded={open} aria-controls="credits" onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="4.2" r="1.7" fill="currentColor" /><path d="M10 8.6v8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
      </button>
    </footer>
  )
}
