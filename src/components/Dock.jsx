'use client'

import { memo } from 'react'
import TimeBar from './TimeBar'

const RATES = [1, 10, 60]

function Dock({ engine, state }) {
  const { count, first, trouble } = state
  const trains = trouble ? 'No train times. Retrying.'
    : count ? `${count} train${count > 1 ? 's' : ''} running`
      : first ? `First train ${first}` : 'No trains running'
  return (
    <section className="dock card" data-block aria-label="Time controls">
      <div className="when">
        <strong>{state.clock}</strong>
        <p><span className="day">{state.weekday} in Kochi</span><span className="count">{trains}</span></p>
      </div>
      <TimeBar engine={engine} day={state.day} seconds={state.seconds} label={`${state.clock}, ${trains}`} loaded={!trouble} />
      <div className="keys">
        <button type="button" className="play" aria-label={state.playing ? 'Pause' : 'Play'} onClick={engine.toggle}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path d={state.playing ? 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z' : 'M6 3.5v13l11-6.5z'} fill="currentColor" />
          </svg>
        </button>
        <div className="rates" role="group" aria-label="Speed">
          {RATES.map(r => (
            <button type="button" key={r} aria-pressed={state.playing && state.rate === r} onClick={() => engine.setRate(r)}>{r}x</button>
          ))}
        </div>
        <button type="button" className="now" aria-pressed={state.live} onClick={engine.setNow}>Now</button>
      </div>
    </section>
  )
}

export default memo(Dock)
