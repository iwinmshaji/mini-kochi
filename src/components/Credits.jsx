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
    <div className="credit" ref={box}>
      <button type="button" aria-expanded={open} aria-controls="credits" onClick={() => setOpen(!open)}>Credits</button>
      {open && (
        <div id="credits" className="card" data-block>
          <p>Simulated from the KMRL timetable valid to 31 Dec 2025. Not for travel planning.</p>
          <p>Contains data provided by Kochi Metro Rail Limited, who do not run or approve this site.</p>
          <p>Map: <a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>
          <p><a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a></p>
          <p>Photos from Wikimedia Commons, cropped. Names are under each photo.</p>
          <p>Trains are drawn larger than real life. Most building heights are estimates.</p>
          <p><a href="https://github.com/nagix/mini-tokyo-3d">Inspired by Mini Tokyo 3D</a>, <a href="/licences.txt">software licences</a></p>
        </div>
      )}
    </div>
  )
}
