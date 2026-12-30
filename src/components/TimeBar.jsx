'use client'

import { useEffect, useRef, useState } from 'react'

function draw(canvas, engine, day, { width, height }) {
  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  const c = canvas.getContext('2d')
  c.scale(dpr, dpr)
  const sky = c.createLinearGradient(0, 0, width, 0)
  for (let i = 0; i <= 48; i++) sky.addColorStop(i / 48, engine.skyAt(Math.min(i * 1800, 86399)))
  c.fillStyle = sky
  c.fillRect(0, 0, width, height)
  const slots = Math.max(24, Math.floor(width / 7))
  const crowd = engine.density(day, slots)
  const top = Math.max(1, ...crowd)
  const step = width / slots
  c.fillStyle = 'rgba(255,255,255,.92)'
  crowd.forEach((n, i) => {
    if (!n) return
    const h = n / top * (height - 12)
    c.beginPath()
    c.roundRect(i * step + 1, height - h, step - 2, h + 4, 2)
    c.fill()
  })
}

export default function TimeBar({ engine, day, seconds, label, loaded }) {
  const canvas = useRef(null)
  const [size, setSize] = useState(null)

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }))
    watch.observe(canvas.current)
    return () => watch.disconnect()
  }, [])

  useEffect(() => { if (size?.width) draw(canvas.current, engine, day, size) }, [engine, day, size, loaded])

  return (
    <div className="time">
      <div className="track">
        <canvas ref={canvas} />
        <i className="needle" style={{ left: `${seconds / 864}%` }} />
        <input
          type="range" min="0" max="86340" step="60" aria-label="Time of day" aria-valuetext={label}
          value={Math.floor(seconds / 60) * 60} onChange={e => engine.seek(Number(e.target.value))}
        />
      </div>
      <div className="hours" aria-hidden="true"><span>12 am</span><span>6 am</span><span>Noon</span><span>6 pm</span><span>12 am</span></div>
    </div>
  )
}
