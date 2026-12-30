'use client'

import { useEffect, useState } from 'react'

const EVERY = 10 * 60_000

export default function Weather({ onWeather }) {
  const [weather, setWeather] = useState(null)

  useEffect(() => {
    const stop = new AbortController()
    const load = async () => {
      try {
        const r = await fetch('/api/weather', { signal: stop.signal })
        if (!r.ok) throw new Error(r.status)
        setWeather(await r.json())
      } catch {
        if (!stop.signal.aborted) setWeather({ available: false })
      }
    }
    load()
    const timer = setInterval(load, EVERY)
    return () => {
      stop.abort()
      clearInterval(timer)
    }
  }, [])

  useEffect(() => { if (weather) onWeather(weather) }, [weather, onWeather])

  return (
    <aside className="sky card" data-block aria-label="Weather in Kochi now">
      <p>
        {weather?.available && <b>{weather.degrees}°</b>}
        <span>{!weather ? 'Checking weather' : weather.available ? weather.words : 'Weather unavailable'}</span>
      </p>
      <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>
    </aside>
  )
}
