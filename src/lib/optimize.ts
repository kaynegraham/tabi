import { distanceKm, type Coords } from './geo'
import type { Idea } from '../types'

export interface Plan {
  order: Idea[]
  // straight-line kilometres, hotel to first stop included when a start point is known
  before: number
  after: number
  // stops that cannot be placed because they have no location yet
  unplaced: Idea[]
  // timed stops stay in time order and are not moved relative to each other
  anchored: number
}

const at = (i: Idea): Coords => ({ lat: i.lat!, lon: i.lon! })
const hasPlace = (i: Idea) => i.lat !== undefined && i.lon !== undefined

function pathKm(items: Idea[], start?: Coords) {
  const pts = items.filter(hasPlace).map(at)
  if (start) pts.unshift(start)
  let km = 0
  for (let i = 1; i < pts.length; i++) km += distanceKm(pts[i - 1], pts[i])
  return km
}

function* permutations<T>(list: T[]): Generator<T[]> {
  if (list.length <= 1) return yield list
  for (let i = 0; i < list.length; i++) {
    for (const rest of permutations([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest]
  }
}

// Orders a day's stops to reduce backtracking: exact for small days, cheapest insertion with relocation
// for larger ones. Distances are straight-line, which is a good proxy for how spread out the day is.
export function optimizeDay(items: Idea[], start?: Coords): Plan {
  const placed = items.filter(hasPlace)
  const unplaced = items.filter((i) => !hasPlace(i))
  const timed = placed.filter((i) => i.scheduledTime).sort((a, b) => a.scheduledTime!.localeCompare(b.scheduledTime!))
  const free = placed.filter((i) => !i.scheduledTime)
  const before = pathKm(items, start)

  let best: Idea[]
  if (timed.length === 0 && free.length <= 8) {
    let bestKm = Infinity
    best = free
    for (const p of permutations(free)) {
      const km = pathKm(p, start)
      if (km < bestKm) {
        bestKm = km
        best = p
      }
    }
  } else {
    // keep the timed stops as the skeleton and slot each free stop where it adds the least distance
    best = [...timed]
    for (const f of [...free].sort((a, b) => (start ? distanceKm(start, at(a)) - distanceKm(start, at(b)) : 0))) {
      let bestAt = 0
      let bestKm = Infinity
      for (let pos = 0; pos <= best.length; pos++) {
        const km = pathKm([...best.slice(0, pos), f, ...best.slice(pos)], start)
        if (km < bestKm) {
          bestKm = km
          bestAt = pos
        }
      }
      best.splice(bestAt, 0, f)
    }
    // relocate each free stop to its best position until nothing improves
    let improved = true
    for (let round = 0; improved && round < 20; round++) {
      improved = false
      for (const f of free) {
        const without = best.filter((x) => x !== f)
        let cur = pathKm(best, start)
        let pos = best.indexOf(f)
        for (let p = 0; p <= without.length; p++) {
          const trial = [...without.slice(0, p), f, ...without.slice(p)]
          const km = pathKm(trial, start)
          if (km < cur - 1e-9) {
            cur = km
            pos = p
            improved = true
          }
        }
        best = [...without.slice(0, pos), f, ...without.slice(pos)]
      }
    }
  }

  const order = [...best, ...unplaced]
  return { order, before, after: pathKm(order, start), unplaced, anchored: timed.length }
}

export const legsKm = (order: Idea[], start?: Coords) => {
  const placed = order.filter(hasPlace)
  return placed.map((p, i) => distanceKm(i === 0 ? (start ?? at(p)) : at(placed[i - 1]), at(p)))
}
