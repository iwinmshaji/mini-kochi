export const R = 6371008.8
export const LON0 = 76.305
export const LAT0 = 10.02
const D = Math.PI / 180
export const mercX = lon => (lon + 180) / 360
export const mercY = lat => (1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2
export const OX = mercX(LON0)
export const OY = mercY(LAT0)
export const UNIT = 1 / (2 * Math.PI * R * Math.cos(LAT0 * D))
export const toMetres = (lon, lat) => [(mercX(lon) - OX) / UNIT, (OY - mercY(lat)) / UNIT]
export const toLonLat = (x, y) => [
  (x * UNIT + OX) * 360 - 180,
  Math.atan(Math.sinh(Math.PI * (1 - 2 * (OY - y * UNIT)))) / D
]
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const hash = (a, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export class Track {
  constructor(lonlat, km, step = 14) {
    const raw = lonlat.map(p => toMetres(p[0], p[1]))
    let pts = resample(raw, step)
    for (let n = 0; n < 4; n++) {
      pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p : [
        (pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4,
        (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4
      ])
    }
    this.points = pts
    this.at = distances(pts)
    this.km = km
    this.metres = this.at[this.at.length - 1]
  }
  sample(m) {
    const { at, points } = this
    const v = clamp(m, 0, this.metres)
    let lo = 0
    let hi = at.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (at[mid] <= v) lo = mid
      else hi = mid
    }
    const a = points[lo]
    const b = points[hi]
    const t = (v - at[lo]) / (at[hi] - at[lo] || 1)
    const over = m - v
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const n = Math.hypot(dx, dy) || 1
    return { x: lerp(a[0], b[0], t) + dx / n * over, y: lerp(a[1], b[1], t) + dy / n * over, dx: dx / n, dy: dy / n }
  }
  metresAt(km) {
    return km / this.km * this.metres
  }
}

function distances(pts) {
  const out = [0]
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return out
}

function resample(pts, step) {
  const at = distances(pts)
  const total = at[at.length - 1]
  const n = Math.round(total / step)
  const out = []
  let j = 0
  for (let i = 0; i <= n; i++) {
    const d = total * i / n
    while (j < at.length - 2 && at[j + 1] < d) j++
    const t = (d - at[j]) / (at[j + 1] - at[j] || 1)
    out.push([lerp(pts[j][0], pts[j + 1][0], t), lerp(pts[j][1], pts[j + 1][1], t)])
  }
  return out
}
