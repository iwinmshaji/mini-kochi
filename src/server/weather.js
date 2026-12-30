const MODELS = ['best_match', 'ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'ukmo_seamless']
const FIELDS = { degrees: 'temperature_2m', wet: 'precipitation', cloud: 'cloud_cover', code: 'weather_code' }
const URL = `https://api.open-meteo.com/v1/forecast?latitude=9.97&longitude=76.28&minutely_15=${Object.values(FIELDS)}&past_minutely_15=4&forecast_minutely_15=8&timeformat=unixtime&models=${MODELS}`
const KEEP = 15 * 60_000
const STALE = 3 * 3600_000
const RETRY = 60_000
const DROPS = 0.05
const WET = [[57, 'Drizzle'], [67, 'Rain'], [77, 'Hail'], [82, 'Showers'], [99, 'Thunderstorm']]

const median = list => {
  const v = [...list].sort((a, b) => a - b)
  const mid = v.length >> 1
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}
const most = (list, test) => list.filter(test).length * 2 > list.length

export function read(reply, ms) {
  const data = reply?.minutely_15
  const at = (data?.time ?? []).findLastIndex(t => t * 1000 <= ms)
  const views = MODELS
    .map(m => Object.fromEntries(Object.entries(FIELDS).map(([key, field]) => [key, data?.[`${field}_${m}`]?.[at]])))
    .filter(v => Object.values(v).every(Number.isFinite))
  if (views.length < 2) throw new Error('unexpected weather reply')
  const cloud = median(views.map(v => v.cloud))
  const raining = views.filter(v => v.wet >= DROPS)
  const wet = raining.length * 2 > views.length
  const code = wet ? Math.max(51, Math.round(median(raining.map(v => v.code)))) : 0
  const dry = most(views, v => v.code === 45 || v.code === 48) ? 'Foggy' : cloud < 25 ? 'Clear' : cloud < 75 ? 'Partly cloudy' : 'Cloudy'
  return {
    available: true,
    degrees: Math.round(median(views.map(v => v.degrees))),
    words: wet ? WET.find(([top]) => code <= top)[1] : dry,
    rain: wet ? Math.min(1, 0.15 + median(raining.map(v => v.wet)) / 2.5) : 0,
    cloud: cloud / 100
  }
}

export function weatherService({ fetcher = (...a) => fetch(...a), now = Date.now } = {}) {
  let good = null
  let nextTry = 0
  let pending = null
  async function refresh() {
    try {
      const r = await fetcher(URL, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
      if (!r.ok) throw new Error(`weather service ${r.status}`)
      good = { at: now(), value: read(await r.json(), now()) }
      nextTry = now() + KEEP
    } catch (error) {
      console.warn('weather:', error.message)
      nextTry = now() + RETRY
    }
  }
  return async () => {
    if (now() >= nextTry) {
      pending ??= refresh().finally(() => { pending = null })
      await pending
    }
    return good && now() - good.at < STALE ? good.value : { available: false }
  }
}

globalThis.kochiWeather ??= weatherService()
export const getWeather = () => globalThis.kochiWeather()
