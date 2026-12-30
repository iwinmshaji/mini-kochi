import earcut from 'earcut'
import { PbfReader } from 'pbf'
import { VectorTile, classifyRings } from '@mapbox/vector-tile'
import { OX, OY, UNIT, hash } from './geo.js'

export const Z = 14
export const N = 2 ** Z
export const SPAN = 1 / N / UNIT
const SIZE = 384
const linear = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const colour = hex => [1, 3, 5].map(i => Math.round(linear(parseInt(hex.slice(i, i + 2), 16) / 255) * 255))
const WALLS = ['#fbf6ea', '#f7e3cf', '#f4d9a8', '#dcebdc', '#cfe4ea', '#f3cfc0', '#ffffff', '#e9e4da', '#e6d3e2', '#f0ead2'].map(colour)
const CLAY = ['#c2603c', '#b4512f', '#cf7748', '#a84a34', '#c86a4a'].map(colour)
const FLAT = ['#e2ded2', '#d5d2c6', '#c6cbc8', '#dcd3c2', '#79a5b8', '#e9e6dc'].map(colour)
const WARM = { motorway: 1, trunk: 1, primary: 1, secondary: 0.8, tertiary: 0.65, minor: 0.4 }

function height(p, area, r) {
  const h = p.render_height
  if (h > 0 && h !== 5) return h
  if (area < 110) return 3.6 + r * 1.6
  if (area < 320) return 4.5 + r * 4.5
  if (area < 900) return 7 + r * 9
  return 8 + r * 12
}

export function buildTile(tx, ty, buffer, detail) {
  const out = { x: (tx / N - OX) / UNIT, y: (OY - ty / N) / UNIT, buildings: 0 }
  const tile = new VectorTile(new PbfReader(new Uint8Array(buffer)))
  const { x: x0, y: y0 } = out
  const mask = new OffscreenCanvas(SIZE, SIZE)
  const ctx = mask.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, SIZE, SIZE)

  const each = (name, fn) => {
    const l = tile.layers[name]
    if (!l) return
    for (let i = 0; i < l.length; i++) fn(l.feature(i), l.extent)
  }
  const trace = (rings, ext) => {
    ctx.beginPath()
    for (const r of rings) r.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x / ext * SIZE, p.y / ext * SIZE))
  }

  each('landcover', (f, ext) => {
    if (f.type !== 3) return
    const c = f.properties.class
    ctx.fillStyle = c === 'wood' ? '#0f0' : '#070'
    if (c === 'wood' || c === 'grass' || c === 'farmland') {
      trace(f.loadGeometry(), ext)
      ctx.fill('evenodd')
    }
  })

  const wp = []
  const wt = []
  const wi = []
  each('water', (f, ext) => {
    if (f.type !== 3) return
    const rings = f.loadGeometry()
    ctx.fillStyle = '#f00'
    trace(rings, ext)
    ctx.fill('evenodd')
    for (const poly of classifyRings(rings)) {
      const flat = []
      const holes = []
      poly.forEach((r, k) => {
        if (k) holes.push(flat.length / 2)
        for (const p of r) flat.push(p.x / ext, p.y / ext)
      })
      const base = wp.length / 3
      for (let i = 0; i < flat.length; i += 2) {
        wp.push(flat[i] * SPAN, -flat[i + 1] * SPAN, 0.2)
        wt.push(flat[i], flat[i + 1])
      }
      for (const i of earcut(flat, holes)) wi.push(base + i)
    }
  })
  if (wi.length) out.water = { position: new Float32Array(wp), tile: new Float32Array(wt), index: new Uint32Array(wi) }

  const lp = []
  const lc = []
  const ls = []
  each('transportation', (f, ext) => {
    if (f.type !== 2) return
    const k = WARM[f.properties.class]
    const rings = f.loadGeometry()
    ctx.strokeStyle = '#f00'
    ctx.lineWidth = k ? 3 + k * 2 : 1.6
    trace(rings, ext)
    ctx.stroke()
    if (!k) return
    const gap = k > 0.7 ? 44 : k > 0.5 ? 60 : 95
    for (const r of rings) {
      let carry = gap * hash(r[0].x, r[0].y)
      for (let i = 1; i < r.length; i++) {
        const ax = r[i - 1].x / ext * SPAN
        const ay = r[i - 1].y / ext * SPAN
        const dx = r[i].x / ext * SPAN - ax
        const dy = r[i].y / ext * SPAN - ay
        const len = Math.hypot(dx, dy)
        let d = carry
        for (; d < len; d += gap) {
          const x = ax + dx * d / len
          const y = ay + dy * d / len
          if (x < 0 || y < 0 || x > SPAN || y > SPAN) continue
          lp.push(x, -y, 7)
          lc.push(1 * k, 0.58 * k, 0.24 * k)
          ls.push(17 + 15 * k)
        }
        carry = d - len
      }
    }
  })
  if (lp.length) out.lamps = { position: new Float32Array(lp), colour: new Float32Array(lc), size: new Float32Array(ls) }

  const pos = []
  const nor = []
  const col = []
  const win = []
  const push = (x, y, z, nx, ny, nz, c, u, h, seed, kind) => {
    pos.push(x, y, z)
    nor.push(nx * 127, ny * 127, nz * 127)
    col.push(c[0], c[1], c[2])
    win.push(u, h, seed, kind)
  }
  each('building', (f, ext) => {
    if (f.type !== 3 || f.properties.hide_3d) return
    for (const poly of classifyRings(f.loadGeometry())) {
      const rings = poly.map(r => {
        const o = r.map(p => [p.x / ext * SPAN, -p.y / ext * SPAN])
        const a = o[0]
        const b = o[o.length - 1]
        if (a[0] === b[0] && a[1] === b[1]) o.pop()
        return o
      }).filter(r => r.length > 2)
      if (!rings.length) continue
      const outer = rings[0]
      let area = 0
      let cx = 0
      let cy = 0
      outer.forEach((p, i) => {
        const q = outer[(i + 1) % outer.length]
        area += p[0] * q[1] - q[0] * p[1]
        cx += p[0]
        cy += p[1]
      })
      cx /= outer.length
      cy /= outer.length
      if (cx < 0 || cx > SPAN || cy > 0 || cy < -SPAN) continue
      const turn = area > 0 ? 1 : -1
      area = Math.abs(area) / 2
      if (area < 14) continue
      ctx.fillStyle = '#f00'
      trace([poly[0]], ext)
      ctx.fill()
      const seed = hash(Math.round(cx + x0), Math.round(cy + y0))
      const seed2 = hash(seed * 91, 7)
      const h = height(f.properties, area, seed)
      const z0 = f.properties.render_min_height || 0
      const wall = WALLS[Math.floor(seed2 * WALLS.length)]
      out.buildings++
      rings.forEach((r, k) => {
        const s = k ? -turn : turn
        let u = seed * 10
        r.forEach((p, i) => {
          const q = r[(i + 1) % r.length]
          const a = s > 0 ? p : q
          const b = s > 0 ? q : p
          const len = Math.hypot(b[0] - a[0], b[1] - a[1])
          if (len < 0.05) return
          const nx = (b[1] - a[1]) / len
          const ny = -(b[0] - a[0]) / len
          const e = u + len
          push(a[0], a[1], z0, nx, ny, 0, wall, u, h, seed, 0)
          push(b[0], b[1], z0, nx, ny, 0, wall, e, h, seed, 0)
          push(b[0], b[1], h, nx, ny, 0, wall, e, h, seed, 0)
          push(a[0], a[1], z0, nx, ny, 0, wall, u, h, seed, 0)
          push(b[0], b[1], h, nx, ny, 0, wall, e, h, seed, 0)
          push(a[0], a[1], h, nx, ny, 0, wall, u, h, seed, 0)
          u = e
        })
      })
      const house = rings.length === 1 && outer.length < 9 && area < 420 && h < 11 && seed2 < 0.78
      if (house) {
        const c = CLAY[Math.floor(seed * CLAY.length)]
        const rise = Math.min(3.4, 1.2 + Math.sqrt(area) * 0.14)
        outer.forEach((p, i) => {
          const q = outer[(i + 1) % outer.length]
          const a = turn > 0 ? p : q
          const b = turn > 0 ? q : p
          const ex = (b[0] - a[0])
          const ey = (b[1] - a[1])
          const n = [ey * rise, -ex * rise, ex * (cy - a[1]) - ey * (cx - a[0])]
          const size = Math.hypot(...n) || 1
          push(a[0], a[1], h, n[0] / size, n[1] / size, n[2] / size, c, 0, h, seed, 1)
          push(b[0], b[1], h, n[0] / size, n[1] / size, n[2] / size, c, 0, h, seed, 1)
          push(cx, cy, h + rise, n[0] / size, n[1] / size, n[2] / size, c, 0, h, seed, 1)
        })
      } else {
        const c = FLAT[Math.floor(seed * FLAT.length)]
        const flat = []
        const holes = []
        rings.forEach((r, k) => {
          if (k) holes.push(flat.length / 2)
          for (const p of r) flat.push(p[0], p[1])
        })
        const tri = earcut(flat, holes)
        for (let i = 0; i < tri.length; i += 3) {
          const [a, b, d] = [tri[i], tri[i + 1], tri[i + 2]]
          const cr = (flat[b * 2] - flat[a * 2]) * (flat[d * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[d * 2] - flat[a * 2])
          for (const j of cr > 0 ? [a, b, d] : [a, d, b]) push(flat[j * 2], flat[j * 2 + 1], h, 0, 0, 1, c, 0, h, seed, 1)
        }
      }
    }
  })
  if (pos.length) out.walls = { position: new Float32Array(pos), normal: new Int8Array(nor), colour: new Uint8Array(col), wall: new Float32Array(win) }

  const px = ctx.getImageData(0, 0, SIZE, SIZE).data
  const spots = [[], []]
  const tries = Math.round(6500 * detail)
  for (let i = 0; i < tries; i++) {
    const u = hash(i + tx * 3.7, ty * 1.3)
    const v = hash(i * 1.9 + ty, tx * 2.1 + 5)
    const o = (Math.floor(v * SIZE) * SIZE + Math.floor(u * SIZE)) * 4
    if (px[o] > 40) continue
    const patchy = hash(Math.floor(u * 14) + tx * 14, Math.floor(v * 14) + ty * 14)
    const chance = px[o + 1] > 200 ? 1 : px[o + 1] > 60 ? 0.6 : 0.12 + patchy * 0.5
    const r = hash(i, 9.4)
    if (r > chance) continue
    spots[hash(i, 4.2) < 0.58 ? 0 : 1].push([u * SPAN, -v * SPAN, 1.15 + hash(i, 1.1) * 0.8, r * 50])
  }
  out.trees = spots.map((list, k) => {
    const matrix = new Float32Array(list.length * 16)
    const tint = new Float32Array(list.length * 3)
    list.forEach(([x, y, s, turn], i) => {
      const c = Math.cos(turn) * s
      const d = Math.sin(turn) * s
      matrix.set([c, d, 0, 0, -d, c, 0, 0, 0, 0, s * (k ? 0.9 : 1.15), 0, x, y, 0, 1], i * 16)
      const light = 0.55 + hash(turn, 2) * 0.45
      tint.set([light * (0.86 + hash(turn) * 0.14), light, light * 0.82], i * 3)
    })
    return { matrix, tint }
  })
  return out
}

export function buffersOf(value, found = []) {
  if (ArrayBuffer.isView(value)) found.push(value.buffer)
  else if (value && typeof value === 'object') for (const v of Object.values(value)) buffersOf(v, found)
  return found
}
