import { afterEach, describe, expect, it } from 'vitest'
import { clockText, dateToDay, dayToDate, fromKochi, kochiClock, waitText } from '@/lib/time'

const zone = process.env.TZ
afterEach(() => { process.env.TZ = zone ?? '' })

describe('Kochi time', () => {
  it.each(['America/New_York', 'Asia/Tokyo', 'UTC', 'Asia/Kolkata'])('is the same for a visitor in %s', tz => {
    process.env.TZ = tz
    const { day, seconds, weekday } = kochiClock(Date.parse('2026-12-30T20:15:30Z'))
    expect(dayToDate(day)).toBe('2026-12-31')
    expect(clockText(seconds)).toBe('01:45')
    expect(weekday).toBe(4)
  })
  it('converts both ways', () => {
    const ms = Date.parse('2027-01-03T05:00:00+05:30')
    const { day, seconds, weekday } = kochiClock(ms)
    expect(fromKochi(day, seconds)).toBe(ms)
    expect(weekday).toBe(0)
  })
  it('shows 24:10 as 00:10', () => expect(clockText(24 * 3600 + 600)).toBe('00:10'))
  it('accepts only real dates', () => {
    expect(dayToDate(dateToDay('2028-02-29'))).toBe('2028-02-29')
    for (const bad of ['2027-02-29', '2026-13-01', '30-12-2026', '', undefined, "2026-01-01'"]) expect(dateToDay(bad)).toBeNull()
  })
  it('writes waiting times', () => {
    expect([10, 50, 600, 3590, 3600, 5400].map(waitText)).toEqual(['now', '1 min', '10 min', '1 h 0 min', '1 h 0 min', '1 h 30 min'])
  })
})
