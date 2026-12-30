const FIRST = new Set(['ALVA', 'EDAP', 'MGRD', 'VYTA', 'TPHT', 'KLMT', 'JLSD', 'ERSH'])
const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]

export class Labels {
  constructor({ tags, tip, stations, onPick }) {
    this.tip = tip
    this.names = new Map(stations.map(s => [s.id, s.name]))
    this.tags = new Map(stations.map(s => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'tag'
      el.textContent = s.name
      el.onclick = () => onPick(s.id)
      tags.append(el)
      return [s.id, { el, width: 0 }]
    }))
    this.forget = () => { for (const t of this.tags.values()) t.width = 0 }
    document.fonts?.addEventListener('loadingdone', this.forget)
    this.blocks = []
    this.checked = 0
  }

  draw({ scene, selected, hovered, follow }) {
    const now = performance.now()
    if (now - this.checked > 200) {
      this.checked = now
      this.blocks = [...document.querySelectorAll('[data-block]')].map(e => e.getBoundingClientRect())
        .filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom])
    }
    const taken = [...this.blocks]
    const key = selected?.kind === 'train' ? selected.key : hovered ?? follow?.key
    const train = key && scene.metro.trains.find(t => t.key === key)
    const spot = train && scene.screen(train.x, train.y, train.z)
    this.tip.hidden = !spot
    if (spot) {
      const text = `To ${this.names.get(train.trip.stops.at(-1).id)}`
      if (this.tip.textContent !== text) this.tip.textContent = text
      this.tip.style.transform = `translate(${spot.x.toFixed(1)}px,${spot.y.toFixed(1)}px) translate(-50%,-175%)`
      taken.push([spot.x - 66, spot.y - 58, spot.x + 66, spot.y - 10])
    }
    const order = scene.metro.stops.map(s => ({ id: s.id, p: scene.screen(s.x, s.y, s.z) }))
      .sort((a, b) => (selected?.id === b.id) - (selected?.id === a.id) || FIRST.has(b.id) - FIRST.has(a.id) || (a.p?.far ?? 9) - (b.p?.far ?? 9))
    for (const { id, p } of order) {
      const tag = this.tags.get(id)
      tag.width ||= tag.el.offsetWidth
      let show = Boolean(p) && p.x > tag.width / 2 + 4 && p.x < innerWidth - tag.width / 2 - 4 && p.y > 40 && p.y < innerHeight && p.far < 2.6
      if (show) {
        const box = [p.x - tag.width / 2 - 4, p.y - 36, p.x + tag.width / 2 + 4, p.y]
        show = !taken.some(t => hits(t, box))
        if (show) {
          taken.push(box)
          tag.el.style.transform = `translate(${(p.x - tag.width / 2).toFixed(1)}px,${(p.y - 34).toFixed(1)}px)`
        }
      }
      if (tag.show !== show) tag.el.style.visibility = (tag.show = show) ? 'visible' : 'hidden'
      const on = selected?.id === id
      if (tag.on !== on) tag.el.classList.toggle('on', tag.on = on)
    }
  }

  pick(scene, point, reach) {
    let best = null
    let near = reach
    const look = (item, x, y, z) => {
      const p = scene.screen(x, y, z)
      const d = p ? Math.hypot(p.x - point.x, p.y - point.y) : Infinity
      if (d < near) {
        near = d
        best = item
      }
    }
    for (const t of scene.metro.trains) look({ kind: 'train', key: t.key }, t.x, t.y, t.z)
    if (best) return best
    for (const s of scene.metro.stops) look({ kind: 'station', id: s.id }, s.x, s.y, scene.metro.height)
    return best
  }

  dispose() {
    document.fonts?.removeEventListener('loadingdone', this.forget)
    for (const { el } of this.tags.values()) el.remove()
  }
}
