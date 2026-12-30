export const DAY = 86400
const IST = 19800
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function kochiClock(ms) {
  const local = ms / 1000 + IST
  const day = Math.floor(local / DAY)
  return { day, seconds: local - day * DAY, weekday: (((day + 4) % 7) + 7) % 7 }
}

export const fromKochi = (day, seconds) => (day * DAY + seconds - IST) * 1000
export const dayToDate = day => new Date(day * DAY * 1000).toISOString().slice(0, 10)

export function dateToDay(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '')) return null
  const ms = Date.parse(`${text}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text) return null
  return ms / 1000 / DAY
}

export function clockText(seconds) {
  const v = ((Math.floor(seconds) % DAY) + DAY) % DAY
  return `${String(Math.floor(v / 3600)).padStart(2, '0')}:${String(Math.floor(v / 60) % 60).padStart(2, '0')}`
}

export function waitText(seconds) {
  if (seconds < 45) return 'now'
  const minutes = Math.max(1, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}
