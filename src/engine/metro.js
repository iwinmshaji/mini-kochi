import * as THREE from 'three'
import { patch, glowMaterial } from './shade.js'

const C = h => new THREE.Color(h)
const TEAL = C('#0aa9a4')
const DEEP = C('#0b6f78')
const WHITE = C('#f6fbfa')
const DARK = C('#1c3038')
const GLASS = C('#23424d')
const LAMP = C('#fff3d0')
const DECK = C('#e6e3da')
const SIDE = C('#cfcbc0')
const YELLOW = C('#ffcf1a')

const lit = {
  head: 'attribute float aLit; varying float vLit;',
  vertex: 'vLit = aLit;',
  fragHead: 'varying float vLit;',
  glow: 'totalEmissiveRadiance += (vLit < 1.5 ? vec3(1.0, .82, .5) * 1.15 : diffuseColor.rgb * .9) * step(.5, vLit) * uGlow + diffuseColor.rgb * .6 * uGlow * step(.2, vLit) * step(vLit, .45);'
}

class Shape {
  constructor() {
    this.p = []
    this.n = []
    this.c = []
    this.l = []
  }
  tri(a, b, c, colour, glow = 0) {
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a))
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a))).normalize()
    for (const v of [a, b, c]) {
      this.p.push(...v)
      this.n.push(n.x, n.y, n.z)
      this.c.push(colour.r, colour.g, colour.b)
      this.l.push(glow)
    }
  }
  quad(a, b, c, d, colour, glow) {
    this.tri(a, b, c, colour, glow)
    this.tri(a, c, d, colour, glow)
  }
  box(x0, x1, y0, y1, z0, z1, colour, glow) {
    const v = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0]
    this.quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1), colour, glow)
    this.quad(v(1, 1, 0), v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), colour, glow)
    this.quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1), colour, glow)
    this.quad(v(0, 1, 0), v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), colour, glow)
    this.quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), colour, glow)
    this.quad(v(0, 1, 0), v(1, 1, 0), v(1, 0, 0), v(0, 0, 0), colour, glow)
  }
  done() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('aLit', new THREE.Float32BufferAttribute(this.l, 1))
    return g
  }
}

const HALF = [[1.2, 0.25], [1.44, 0.55], [1.46, 1.35], [1.46, 2.45], [1.4, 2.95], [1.12, 3.4], [0.55, 3.62], [0, 3.66]]
const BAND = [DARK, TEAL, null, TEAL, TEAL, TEAL, WHITE]

function car(nose) {
  const s = new Shape()
  const L = 10.4
  const cuts = [[-L, 1], [-L + 1.1, 1]]
  const end = nose ? L - 3.4 : L - 1.1
  let x = -L + 1.1
  let i = 0
  while (x < end - 0.4) {
    x = Math.min(end, x + (i++ % 2 ? 0.7 : 2.4))
    cuts.push([x, 1])
  }
  if (nose) cuts.push([L - 2, 0.985], [L - 0.7, 0.9], [L, 0.72])
  else cuts.push([L, 1])
  const at = (k, j, side) => {
    const [cx, f] = cuts[k]
    const [y, z] = HALF[j]
    const low = nose && f < 1
    return [cx, y * f * side, low ? 0.25 + (z - 0.25) * (z > 1.4 ? 1 - (1 - f) * 1.15 : 1) : z]
  }
  for (let k = 0; k < cuts.length - 1; k++) {
    for (let j = 0; j < HALF.length - 1; j++) {
      const front = nose && cuts[k + 1][1] < 1
      const window = j === 2 && ((k > 0 && k % 2 === 1 && !front && k < cuts.length - 2) || (front && k < cuts.length - 3))
      const colour = j === 2 ? (window ? GLASS : front ? DARK : WHITE) : BAND[j]
      const glow = window && !front ? 1 : 0.3
      s.quad(at(k, j, 1), at(k, j + 1, 1), at(k + 1, j + 1, 1), at(k + 1, j, 1), colour, glow)
      s.quad(at(k, j, -1), at(k + 1, j, -1), at(k + 1, j + 1, -1), at(k, j + 1, -1), colour, glow)
    }
  }
  for (const k of [0, cuts.length - 1]) {
    const f = k ? 1 : -1
    for (let j = 0; j < HALF.length - 1; j++) {
      const colour = k && nose ? (j < 2 ? TEAL : j < 4 ? GLASS : DEEP) : DARK
      const q = [at(k, j, -1), at(k, j, 1), at(k, j + 1, 1), at(k, j + 1, -1)]
      if (f > 0) s.quad(...q, colour)
      else s.quad(q[3], q[2], q[1], q[0], colour)
    }
  }
  if (nose) for (const y of [-0.72, 0.72]) s.box(L - 0.25, L + 0.12, y - 0.24, y + 0.24, 0.85, 1.15, LAMP, 2)
  return s.done()
}

function station() {
  const s = new Shape()
  s.box(-38, 38, -10, 10, -1.3, 0, DECK)
  for (const f of [-1, 1]) {
    s.box(-37, 37, f > 0 ? 5 : -10, f > 0 ? 10 : -5, 0, 1.1, WHITE)
    s.box(-37, 37, f > 0 ? 9.7 : -10, f > 0 ? 10 : -9.7, 1.1, 3.3, GLASS, 1)
    s.box(-37, 37, f > 0 ? 9.6 : -10.1, f > 0 ? 10.1 : -9.6, 3.3, 4.6, TEAL)
    for (let x = -32; x <= 32; x += 16) s.box(x - 0.4, x + 0.4, f * 8 - 0.4, f * 8 + 0.4, 1.1, 7, WHITE)
    s.box(-9, 9, f > 0 ? 10.1 : -10.5, f > 0 ? 10.5 : -10.1, 2.6, 5.4, YELLOW, 2)
  }
  const n = 12
  const arc = (k, x, lift) => {
    const a = Math.PI * (k / n)
    return [x, -Math.cos(a) * 11.4, 4.7 + Math.sin(a) * 4.6 + lift]
  }
  for (let k = 0; k < n; k++) {
    if (k > 3 && k < n - 4) continue
    const colour = k === 3 || k === n - 4 ? TEAL : WHITE
    const glow = 0
    s.quad(arc(k, -40, 0.5), arc(k, 40, 0.5), arc(k + 1, 40, 0.5), arc(k + 1, -40, 0.5), colour, glow)
    s.quad(arc(k, -40, 0), arc(k + 1, -40, 0), arc(k + 1, 40, 0), arc(k, 40, 0), LAMP, 1)
    for (const x of [-40, 40]) {
      const q = [arc(k, x, 0), arc(k + 1, x, 0), arc(k + 1, x, 0.5), arc(k, x, 0.5)]
      if (x < 0) s.quad(...q, TEAL)
      else s.quad(q[3], q[2], q[1], q[0], TEAL)
    }
  }
  return s.done()
}

function pillar() {
  const s = new Shape()
  s.box(-0.95, 0.95, -0.95, 0.95, 0, 0.84, SIDE)
  s.box(-1.05, 1.05, -2.9, 2.9, 0.84, 1, DECK)
  return s.done()
}

const solid = () => patch(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.BackSide }), { ...lit, sink: false, key: 'metro' })

export class Metro {
  constructor(track, stations, detail = 1) {
    this.track = track
    this.group = new THREE.Group()
    this.scale = 0
    this.max = 24
    this.trains = []
    const material = solid()
    const inst = (g, n) => {
      const m = new THREE.InstancedMesh(g, material, n)
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = true
      this.group.add(m)
      return m
    }
    this.cab = inst(car(true), this.max * 2)
    this.mid = inst(car(false), this.max)
    this.stops = stations.map(s => ({ ...s, m: track.metresAt(s.km) }))
    this.halls = inst(station(), stations.length)
    this.gap = 34
    this.pillars = inst(pillar(), Math.floor(track.metres / this.gap))
    this.deck = new THREE.Mesh(new THREE.BufferGeometry(), material)
    this.deck.castShadow = this.deck.receiveShadow = true
    this.deck.frustumCulled = false
    this.group.add(this.deck)
    this.makeDeck()

    this.lights = this.points(this.max * 3 + stations.length)
    this.lampStep = 48
    const n = Math.floor(track.metres / this.lampStep)
    this.lamps = this.points(n)
    for (let i = 0; i < n; i++) {
      const p = track.sample((i + 0.5) * this.lampStep)
      this.lamps.geometry.attributes.position.setXYZ(i, p.x, p.y, 0)
      this.lamps.geometry.attributes.aColour.setXYZ(i, 0.25, 0.75, 0.78)
      this.lamps.geometry.attributes.aSize.setX(i, 20)
    }
  }
  points(n) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aColour', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
    const p = new THREE.Points(g, glowMaterial())
    p.frustumCulled = false
    p.renderOrder = 6
    this.group.add(p)
    return p
  }
  makeDeck() {
    const n = this.track.points.length
    const cross = [[-1, -0.2], [-1, 0.95], [-0.86, 0.95], [-0.86, 0], [0.86, 0], [0.86, 0.95], [1, 0.95], [1, -0.2], [0.5, -1.3], [-0.5, -1.3]]
    this.cross = cross
    const faces = cross.length
    const g = this.deck.geometry
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * faces * 2 * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * faces * 2 * 3), 3))
    const col = new Float32Array(n * faces * 2 * 3)
    const glow = new Float32Array(n * faces * 2)
    const idx = []
    for (let i = 0; i < n; i++) {
      for (let f = 0; f < faces; f++) {
        const c = f === 3 ? C('#d9d6cb') : f === 0 || f === 6 ? WHITE : f === 1 || f === 5 ? TEAL : SIDE
        for (let k = 0; k < 2; k++) {
          const v = (i * faces + f) * 2 + k
          col.set([c.r, c.g, c.b], v * 3)
        }
        if (i < n - 1) {
          const a = (i * faces + f) * 2
          const b = a + faces * 2
          idx.push(a, a + 1, b + 1, a, b + 1, b)
        }
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aLit', new THREE.BufferAttribute(glow, 1))
    g.setIndex(idx)
  }
  resize(s) {
    if (Math.abs(s / (this.scale || 1e-6) - 1) < 0.025) return false
    this.scale = s
    this.height = 7 + 3.4 * s
    const { track, cross, height } = this
    const half = 5.6 * s
    const thick = 1.15 * s
    const pos = this.deck.geometry.attributes.position.array
    const nor = this.deck.geometry.attributes.normal.array
    const pts = track.points
    let o = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const rx = (b[1] - a[1]) / d
      const ry = -(b[0] - a[0]) / d
      for (let f = 0; f < cross.length; f++) {
        const p = cross[f]
        const q = cross[(f + 1) % cross.length]
        const e = Math.hypot((q[0] - p[0]) * half, (q[1] - p[1]) * thick) || 1
        const side = -(q[1] - p[1]) * thick / e
        const up = (q[0] - p[0]) * half / e
        for (const c of [p, q]) {
          pos[o] = pts[i][0] + rx * c[0] * half
          pos[o + 1] = pts[i][1] + ry * c[0] * half
          pos[o + 2] = height + c[1] * thick
          nor[o] = rx * side
          nor[o + 1] = ry * side
          nor[o + 2] = up
          o += 3
        }
      }
    }
    this.deck.geometry.attributes.position.needsUpdate = true
    this.deck.geometry.attributes.normal.needsUpdate = true

    const under = height - 1.3 * thick
    for (let i = 0; i < this.pillars.count; i++) {
      const p = track.sample((i + 0.5) * this.gap)
      this.place(this.pillars, i, p, 1, 0, 0, [s * 0.95, s * 1.25, under])
    }
    this.stops.forEach((st, i) => {
      const p = track.sample(st.m)
      st.x = p.x
      st.y = p.y
      st.z = height + 11 * Math.min(s, 5)
      this.place(this.halls, i, p, 1, 0, height + 0.1, [Math.min(s, 5) * 0.66, s * 1.02, Math.min(s, 5)])
    })
    const lamp = this.lamps.geometry.attributes.position
    for (let i = 0; i < lamp.count; i++) lamp.setZ(i, height + 1.5 * s)
    lamp.needsUpdate = true
    this.lamps.geometry.attributes.aSize.array.fill(9 + 7 * s)
    this.lamps.geometry.attributes.aSize.needsUpdate = true
    this.pillars.instanceMatrix.needsUpdate = true
    this.halls.instanceMatrix.needsUpdate = true
    return true
  }
  place(mesh, i, p, way, offset, z, s) {
    const dx = p.dx * way
    const dy = p.dy * way
    const m = mesh.instanceMatrix.array
    const o = i * 16
    m[o] = dx * s[0]
    m[o + 1] = dy * s[0]
    m[o + 2] = 0
    m[o + 3] = 0
    m[o + 4] = -dy * s[1]
    m[o + 5] = dx * s[1]
    m[o + 6] = 0
    m[o + 7] = 0
    m[o + 8] = 0
    m[o + 9] = 0
    m[o + 10] = s[2]
    m[o + 11] = 0
    m[o + 12] = p.x - dy * offset
    m[o + 13] = p.y + dx * offset
    m[o + 14] = z
    m[o + 15] = 1
  }
  dispose() {
    this.group.traverse(o => {
      if (o.isInstancedMesh) o.dispose()
      o.geometry?.dispose()
      o.material?.dispose()
    })
  }
  update(running) {
    const s = this.trainScale
    const z = this.height + 0.15 * this.scale
    const pos = this.lights.geometry.attributes.position
    const col = this.lights.geometry.attributes.aColour
    const size = this.lights.geometry.attributes.aSize
    size.array.fill(0)
    let g = 0
    const light = (x, y, h, r, gg, b, w) => {
      pos.setXYZ(g, x, y, h)
      col.setXYZ(g, r, gg, b)
      size.setX(g++, w)
    }
    this.trains = running.slice(0, this.max).map((t, i) => {
      const m = this.track.metresAt(t.km)
      const way = t.trip.stops[t.trip.stops.length - 1].km > t.trip.stops[0].km ? 1 : -1
      const lane = 2.7 * s
      const gap = 21.4 * s
      const front = this.track.sample(m + way * gap)
      const mid = this.track.sample(m)
      const back = this.track.sample(m - way * gap)
      this.place(this.cab, i * 2, front, way, lane, z, [s, s * 1.55, s * 1.5])
      this.place(this.cab, i * 2 + 1, back, -way, -lane, z, [s, s * 1.55, s * 1.5])
      this.place(this.mid, i, mid, way, lane, z, [s, s * 1.55, s * 1.5])
      const x = mid.x - mid.dy * way * lane
      const y = mid.y + mid.dx * way * lane
      const nose = this.track.sample(m + way * (gap + 11 * s))
      const nx = nose.x - nose.dy * way * lane
      const ny = nose.y + nose.dx * way * lane
      light(nx, ny, z + 1.9 * s, 1, 0.86, 0.6, 26 * s)
      light(nx + nose.dx * way * 14 * s, ny + nose.dy * way * 14 * s, z, 0.4, 0.33, 0.2, 48 * s)
      light(x, y, z + 2 * s, 0.1, 0.3, 0.32, 95 * s)
      return { ...t, x, y, z: z + 5.6 * s, bearing: Math.atan2(mid.dx * way, mid.dy * way) * 180 / Math.PI }
    })
    this.cab.count = this.trains.length * 2
    this.mid.count = this.trains.length
    this.cab.instanceMatrix.needsUpdate = true
    this.mid.instanceMatrix.needsUpdate = true
    for (const st of this.stops) light(st.x, st.y, this.height + 5 * this.scale, 0.5, 0.36, 0.18, 130 * Math.min(this.scale, 5))
    pos.needsUpdate = col.needsUpdate = size.needsUpdate = true
  }
}
