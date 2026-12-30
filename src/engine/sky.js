import { clamp, lerp } from './geo.js'

const D = Math.PI / 180

export function sun(ms, lon = 76.29, lat = 9.98) {
  const d = ms / 864e5 - 10957.5
  const g = (357.529 + 0.98560028 * d) * D
  const q = 280.459 + 0.98564736 * d
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D
  const e = (23.439 - 3.6e-7 * d) * D
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))
  const dec = Math.asin(Math.sin(e) * Math.sin(l))
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15 * D
  const h = gmst + lon * D - ra
  const p = lat * D
  const up = Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h)
  const east = -Math.cos(dec) * Math.sin(h)
  const north = Math.sin(dec) * Math.cos(p) - Math.cos(dec) * Math.cos(h) * Math.sin(p)
  return { x: east, y: north, z: up, altitude: Math.asin(up) / D }
}

const KEYS = [
  { at: -11, land: '#1b2f45', green: '#17363f', water: '#0b2446', road: '#3d4557', major: '#c98a45', roof: '#24384f', haze: '#101f3a', top: '#0a142b', light: '#8fb0ff', power: 0.8, ambUp: '#5a78c8', ambDown: '#222c50', amb: 0.8, lit: 0.55, glow: 1 },
  { at: -4, land: '#5b5876', green: '#46606c', water: '#55699a', road: '#857b90', major: '#e2a066', roof: '#5a5876', haze: '#c97f86', top: '#4a4b86', light: '#b9a8ff', power: 0.5, ambUp: '#a79be0', ambDown: '#6a5a7c', amb: 1.6, lit: 0.45, glow: 0.85 },
  { at: 3, land: '#e0bf94', green: '#97a669', water: '#86a9ad', road: '#ffeed6', major: '#ffd49a', roof: '#d3a987', haze: '#ffb37c', top: '#f2a07c', light: '#ff9c4e', power: 3, ambUp: '#ffd2c2', ambDown: '#b98476', amb: 1.45, lit: 0.16, glow: 0.3 },
  { at: 14, land: '#ccd793', green: '#88b65b', water: '#57b0ab', road: '#fffaf0', major: '#ffe6ab', roof: '#c8c69a', haze: '#e4ecdc', top: '#9fd3df', light: '#ffe0ae', power: 3, ambUp: '#eaf4ff', ambDown: '#b7b98c', amb: 1.55, lit: 0, glow: 0 },
  { at: 40, land: '#c6da92', green: '#7cb958', water: '#3fafaa', road: '#ffffff', major: '#ffedb9', roof: '#c2cc98', haze: '#d8eef0', top: '#8ed1e6', light: '#fff3dc', power: 2.9, ambUp: '#e6f5ff', ambDown: '#b4c08d', amb: 1.6, lit: 0, glow: 0 }
]
const COLOURS = ['land', 'green', 'water', 'road', 'major', 'roof', 'haze', 'top', 'light', 'ambUp', 'ambDown']
const NUMBERS = ['power', 'amb', 'lit', 'glow']
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
for (const k of KEYS) for (const c of COLOURS) k[c] = rgb(k[c])

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t))
export const css = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`

export function palette(altitude, rain = 0, cloud = 0) {
  let i = 0
  while (i < KEYS.length - 2 && altitude > KEYS[i + 1].at) i++
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const t = clamp((altitude - a.at) / (b.at - a.at), 0, 1)
  const out = { altitude, rain }
  for (const c of COLOURS) out[c] = mix(a[c], b[c], t)
  for (const n of NUMBERS) out[n] = lerp(a[n], b[n], t)
  const gloom = Math.max(rain, cloud * 0.35)
  if (gloom > 0) {
    for (const c of ['land', 'green', 'water', 'road', 'major', 'roof', 'haze', 'top', 'light', 'ambUp', 'ambDown']) {
      const v = out[c]
      const grey = v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15
      const wet = [grey * 0.9, grey * 0.99, grey * 1.08]
      out[c] = mix(v, wet, gloom * 0.55).map(x => x * (1 - gloom * (c === 'light' ? 0 : 0.26)))
    }
    out.power *= 1 - gloom * 0.68
    out.amb *= 1 - gloom * 0.08
    out.lit = Math.min(0.6, out.lit + rain * 0.2)
    out.glow = Math.min(1, out.glow + rain * 0.3)
  }
  return out
}
