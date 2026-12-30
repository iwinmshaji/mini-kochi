const RAMP = 0.2
const TOP = 1 / (1 - RAMP)

export function ease(u) {
  if (u <= 0) return 0
  if (u >= 1) return 1
  if (u < RAMP) return TOP * u * u / (2 * RAMP)
  if (u > 1 - RAMP) return 1 - TOP * (1 - u) ** 2 / (2 * RAMP)
  return TOP * (u - RAMP / 2)
}

export function trainPosition(trip, time) {
  const { stops } = trip
  const last = stops.length - 1
  if (!(time >= stops[0].arrive && time <= stops[last].depart)) return null
  let lo = 0
  let hi = last
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (stops[mid].arrive <= time) lo = mid
    else hi = mid - 1
  }
  const from = stops[lo]
  if (lo === last || time <= from.depart) {
    return { km: from.km, index: lo, next: Math.min(lo + 1, last), stopped: true }
  }
  const to = stops[lo + 1]
  const share = ease((time - from.depart) / (to.arrive - from.depart))
  return { km: from.km + (to.km - from.km) * share, index: lo, next: lo + 1, stopped: false }
}
