import * as THREE from 'three'
import { OX, OY, UNIT } from './geo.js'
import { N, SPAN } from './mesher.js'
import { glowMaterial, patch, waterMaterial } from './shade.js'

const wallMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {
  key: 'building',
  head: 'attribute vec4 aWall; varying vec4 vWall;',
  vertex: 'vWall = aWall;',
  fragHead: 'varying vec4 vWall; float gWin = 0.0, gOn = 0.0;',
  colour: `
if (vWall.w < .5) {
 vec2 g = vec2(vWall.x / 3.4, vLocalZ / 3.3); vec2 f = fract(g), c = floor(g);
 float w = step(.24, f.x) * step(f.x, .76) * step(.32, f.y) * step(f.y, .8);
 float far = smoothstep(.3, .85, max(fwidth(g.x), fwidth(g.y)));
 w = mix(w, .25, far) * step(vLocalZ, vWall.y - .5);
 float r = h21(c * 1.7 + vWall.z * 97.0);
 gOn = mix(step(1.0 - uLit, r), uLit, far); gWin = w;
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .27, .33), w * .55);
 diffuseColor.rgb *= mix(.7, 1.0, smoothstep(0.0, 8.0, vLocalZ));
}`,
  glow: 'totalEmissiveRadiance += mix(vec3(1.0,.56,.2), vec3(1.0,.8,.5), h21(vec2(vWall.z, 3.1))) * gWin * gOn * 1.9;'
})

const leafMaterial = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'leaf' })
const waters = waterMaterial()
waters.side = THREE.DoubleSide
const lamps = glowMaterial()

function paint(g, hex) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}

export function merge(list) {
  const flat = list.map(g => g.index ? g.toNonIndexed() : g)
  const out = new THREE.BufferGeometry()
  const names = Object.keys(flat[0].attributes).filter(n => n !== 'uv')
  for (const n of names) {
    const size = flat[0].attributes[n].itemSize
    const total = flat.reduce((s, g) => s + g.attributes[n].array.length, 0)
    const a = new Float32Array(total)
    let o = 0
    for (const g of flat) {
      a.set(g.attributes[n].array, o)
      o += g.attributes[n].array.length
    }
    out.setAttribute(n, new THREE.BufferAttribute(a, size))
  }
  return out
}

function palm() {
  const parts = [paint(new THREE.CylinderGeometry(0.18, 0.32, 8, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 4), '#9a7f5e')]
  const v = []
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.3
    const c = Math.cos(a)
    const s = Math.sin(a)
    const p = (r, w, z) => [c * r - s * w, s * r + c * w, z]
    const q = [p(0, 0, 8), p(2.1, -0.85, 8.9), p(2.1, 0.85, 8.9), p(4.4, 0, 6.9)]
    v.push(...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3))
  g.computeVertexNormals()
  const n = g.attributes.normal
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.4, n.getY(i) * 0.4, 0.9)
  parts.push(paint(g, '#5f9d3f'))
  return merge(parts)
}

function round() {
  const low = new THREE.IcosahedronGeometry(3.4, 0).scale(1, 1, 0.82).translate(0, 0, 4.6)
  const top = new THREE.IcosahedronGeometry(2.4, 0).scale(1, 1, 0.9).translate(0.7, 0.4, 7)
  return merge([paint(low, '#5c9445'), paint(top, '#74ab51')])
}

const PALM = palm()
const ROUND = round()


const attribute = (array, size, normalised) => new THREE.BufferAttribute(array, size, normalised)

function geometry(attributes, index) {
  const g = new THREE.BufferGeometry()
  for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a)
  if (index) g.setIndex(attribute(index, 1))
  return g
}

function assemble(mesh) {
  const group = new THREE.Group()
  group.position.set(mesh.x, mesh.y, 0)
  if (mesh.water) {
    const { position, tile, index } = mesh.water
    const m = new THREE.Mesh(geometry({ position: attribute(position, 3), aTile: attribute(tile, 2) }, index), waters)
    m.renderOrder = -2
    group.add(m)
  }
  if (mesh.lamps) {
    const { position, colour, size } = mesh.lamps
    const m = new THREE.Points(geometry({ position: attribute(position, 3), aColour: attribute(colour, 3), aSize: attribute(size, 1) }), lamps)
    m.renderOrder = 5
    m.userData.kind = 'glow'
    group.add(m)
  }
  if (mesh.walls) {
    const { position, normal, colour, wall } = mesh.walls
    const m = new THREE.Mesh(geometry({
      position: attribute(position, 3), normal: attribute(normal, 3, true), color: attribute(colour, 3, true), aWall: attribute(wall, 4)
    }), wallMaterial)
    m.castShadow = m.receiveShadow = true
    m.userData.kind = 'wall'
    group.add(m)
  }
  mesh.trees.forEach(({ matrix, tint }, k) => {
    if (!matrix.length) return
    const m = new THREE.InstancedMesh(k ? ROUND : PALM, leafMaterial, 0)
    m.instanceMatrix = new THREE.InstancedBufferAttribute(matrix, 16)
    m.instanceColor = new THREE.InstancedBufferAttribute(tint, 3)
    m.count = matrix.length / 16
    m.castShadow = m.receiveShadow = true
    m.userData.kind = 'tree'
    group.add(m)
  })
  group.userData = { born: performance.now(), buildings: mesh.buildings }
  return group
}

export class City {
  constructor({ detail = 1, limit = 26, workers = 2 } = {}) {
    this.group = new THREE.Group()
    this.tiles = new Map()
    this.queue = []
    this.detail = detail
    this.limit = limit
    this.failed = 0
    this.changed = true
    this.pool = Array.from({ length: workers }, () => {
      const worker = new Worker(new URL('./mesher.worker.js', import.meta.url), { type: 'module' })
      const slot = { worker, load: 0 }
      worker.onmessage = ({ data }) => this.receive(slot, data)
      worker.onerror = e => {
        e.preventDefault()
        this.broken = true
      }
      return slot
    })
  }

  start(url) {
    this.url = url
  }

  look(x, y, radius) {
    if (!this.url) return
    const column = (x * UNIT + OX) * N
    const row = (OY - y * UNIT) * N
    const reach = Math.ceil(radius / SPAN)
    const wanted = []
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const tx = Math.floor(column) + i
        const ty = Math.floor(row) + j
        const d = SPAN * Math.hypot(Math.max(Math.abs(tx + 0.5 - column) - 0.5, 0), Math.max(Math.abs(ty + 0.5 - row) - 0.5, 0))
        if (d < radius) wanted.push({ d, tx, ty, key: `${tx}/${ty}` })
      }
    }
    wanted.sort((a, b) => a.d - b.d)
    wanted.length = Math.min(wanted.length, this.limit)
    this.wanted = new Set(wanted.map(w => w.key))
    this.queue = wanted.filter(w => !this.tiles.has(w.key))
    for (const [key, tile] of this.tiles) {
      if (this.tiles.size <= this.limit + 6) break
      if (tile.group && !this.wanted.has(key)) this.drop(key)
    }
    this.pump()
  }

  pump() {
    while (this.queue.length) {
      const slot = this.pool.reduce((a, b) => b.load < a.load ? b : a)
      if (slot.load >= 2) return
      const { tx, ty, key } = this.queue.shift()
      this.tiles.set(key, {})
      slot.load++
      slot.worker.postMessage({ key, tx, ty, detail: this.detail, url: this.url.replace('{z}', 14).replace('{x}', tx).replace('{y}', ty) })
    }
  }

  receive(slot, { key, mesh, error }) {
    slot.load--
    if (error) {
      this.failed++
      this.tiles.delete(key)
    } else {
      const group = assemble(mesh)
      this.tiles.set(key, { group })
      this.group.add(group)
      this.changed = true
    }
    this.pump()
  }

  drop(key) {
    const { group } = this.tiles.get(key)
    this.tiles.delete(key)
    if (!group) return
    this.group.remove(group)
    for (const m of group.children) {
      if (m.isInstancedMesh) m.dispose()
      else m.geometry.dispose()
    }
  }

  update(now, glow, trees) {
    let moving = false
    const same = glow === this.glow && trees === this.trees
    for (const { group } of this.tiles.values()) {
      if (!group || (group.userData.done && same)) continue
      const t = Math.min(1, (now - group.userData.born) / 900)
      const rise = Math.max(0.001, 1 - (1 - t) ** 3)
      group.userData.done = t === 1
      moving ||= t < 1
      for (const m of group.children) {
        const { kind } = m.userData
        if (kind === 'glow') m.visible = glow
        if (kind === 'tree') m.visible = trees
        if (kind === 'wall' || kind === 'tree') m.scale.z = rise
      }
    }
    this.glow = glow
    this.trees = trees
    const dirty = moving || this.changed || !same
    this.changed = moving
    return dirty
  }

  get progress() {
    if (!this.wanted) return 0
    let n = 0
    for (const [key, t] of this.tiles) if (t.group && this.wanted.has(key)) n++
    return Math.min(1, n / Math.max(1, Math.min(this.wanted.size, 9)))
  }

  dispose() {
    for (const { worker } of this.pool) worker.terminate()
    for (const key of [...this.tiles.keys()]) this.drop(key)
  }
}
