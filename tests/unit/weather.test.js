import { beforeEach, describe, expect, it, vi } from 'vitest'
import { read, weatherService } from '@/server/weather'

const MODELS = ['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'ukmo_seamless']
const reply = views => ({
  minutely_15: Object.assign({ time: [0, 900] }, ...views.map(([degrees, wet, cloud, code], i) => ({
    [`temperature_2m_${MODELS[i]}`]: [degrees, 99],
    [`precipitation_${MODELS[i]}`]: [wet, 99],
    [`cloud_cover_${MODELS[i]}`]: [cloud, 99],
    [`weather_code_${MODELS[i]}`]: [code, 99]
  })))
})
const wet = reply([[27.6, 1, 90, 63], [28, 1.5, 95, 63], [27, 0.5, 90, 61], [28, 0, 80, 3], [29, 1, 100, 65]])
const ok = () => ({ ok: true, json: async () => wet })
beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))

describe('weather', () => {
  it('shows rain when most forecasts agree', () => {
    expect(read(wet, 60_000)).toEqual({ available: true, degrees: 28, words: 'Rain', rain: 0.55, cloud: 0.9 })
  })
  it('stays dry when only one forecast sees drizzle', () => {
    const today = reply([[32.7, 0.03, 76, 51], [30.7, 0, 40, 1], [33.6, 0, 100, 3], [34.2, 0, 54, 2], [32.5, 0, 56, 2]])
    expect(read(today, 60_000)).toEqual({ available: true, degrees: 33, words: 'Partly cloudy', rain: 0, cloud: 0.56 })
  })
  it('ignores traces of rain too small to see', () => {
    expect(read(reply(Array(5).fill([30, 0.03, 90, 51])), 60_000)).toMatchObject({ words: 'Cloudy', rain: 0 })
  })
  it('works when some forecasts are missing', () => {
    expect(read(reply([[30, 0, 10, 0], [31, 0, 12, 0]]), 60_000)).toMatchObject({ words: 'Clear', rain: 0 })
    expect(() => read(reply([[30, 0, 10, 0]]), 60_000)).toThrow('unexpected')
  })
  it('asks once for many visitors and again after 15 minutes', async () => {
    let time = 0
    const fetcher = vi.fn(async () => ok())
    const get = weatherService({ fetcher, now: () => time })
    await Promise.all(Array.from({ length: 50 }, get))
    time = 14 * 60_000
    await get()
    expect(fetcher).toHaveBeenCalledTimes(1)
    time = 15 * 60_000
    await get()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
  it('says unavailable when the service is down and does not ask again at once', async () => {
    const fetcher = vi.fn(async () => { throw new Error('down') })
    const get = weatherService({ fetcher, now: () => 1000 })
    expect(await get()).toEqual({ available: false })
    expect(await get()).toEqual({ available: false })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('keeps the last good weather for a short failure only', async () => {
    let time = 0
    let up = true
    const get = weatherService({ now: () => time, fetcher: async () => up ? ok() : { ok: false, status: 500 } })
    await get()
    up = false
    time = 3600_000
    expect((await get()).degrees).toBe(28)
    time = 4 * 3600_000
    expect(await get()).toEqual({ available: false })
  })
  it('refuses a broken reply', () => expect(() => read({}, 0)).toThrow('unexpected'))
})
