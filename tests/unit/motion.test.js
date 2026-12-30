import { describe, expect, it } from 'vitest'
import { ease, trainPosition } from '@/lib/motion'

const trip = {
  stops: [
    { id: 'A', km: 0, arrive: 100, depart: 130 },
    { id: 'B', km: 2, arrive: 230, depart: 260 },
    { id: 'C', km: 5, arrive: 400, depart: 420 }
  ]
}

describe('trainPosition', () => {
  it('returns nothing before the first stop and after the last stop', () => {
    expect(trainPosition(trip, 99.9)).toBeNull()
    expect(trainPosition(trip, 420.1)).toBeNull()
    expect(trainPosition(trip, NaN)).toBeNull()
  })
  it('waits at every station for the whole stop', () => {
    for (const [i, s] of trip.stops.entries()) {
      for (const t of [s.arrive, (s.arrive + s.depart) / 2, s.depart]) {
        expect(trainPosition(trip, t)).toMatchObject({ km: s.km, index: i, stopped: true })
      }
    }
  })
  it('is between the right two stations', () => {
    const p = trainPosition(trip, 330)
    expect(p).toMatchObject({ index: 1, next: 2, stopped: false })
    expect(p.km).toBeCloseTo(3.5)
  })
  it('never jumps and never moves backwards', () => {
    let before = 0
    for (let t = 100; t <= 420; t += 0.25) {
      const { km } = trainPosition(trip, t)
      expect(km).toBeGreaterThanOrEqual(before)
      expect(km - before).toBeLessThan(0.01)
      before = km
    }
  })
  it('works backwards along the line', () => {
    const back = { stops: [{ km: 5, arrive: 0, depart: 10 }, { km: 2, arrive: 110, depart: 110 }] }
    expect(trainPosition(back, 60).km).toBeCloseTo(3.5)
  })
})

describe('ease', () => {
  it('starts slowly, ends slowly and stays inside 0 to 1', () => {
    expect([ease(-1), ease(0), ease(0.5), ease(1), ease(2)]).toEqual([0, 0, expect.closeTo(0.5), 1, 1])
    expect(ease(0.05)).toBeLessThan(0.05)
    expect(1 - ease(0.95)).toBeLessThan(0.05)
    for (const x of [0.2, 0.8]) expect(ease(x + 1e-9)).toBeCloseTo(ease(x - 1e-9), 6)
  })
})
