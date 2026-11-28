import { priority } from './constants'
import { distanceKm } from './geo'
import { itemsOn } from './schedule'
import type { Category, Idea } from '../types'

const slot: Record<Category, number> = { sight: 1, hike: 1, cars: 1, shopping: 1, other: 1, onsen: 2, food: 2, nightlife: 3 }

// Fills days that are short of things to do with unscheduled ideas from the same city:
// must-dos first, then keen, then maybe, keeping each day's picks close together when coordinates exist.
export function planDays(days: string[], ideas: Idea[], cityOn: (d: string) => string, perDay: number) {
  const remaining = ideas
    .filter((i) => !i.scheduledDay && i.category !== 'other')
    .sort((a, b) => priority(a.priority).rank - priority(b.priority).rank || a.createdAt - b.createdAt)

  const plan = new Map<string, Idea[]>()
  for (const day of days) {
    const city = cityOn(day)
    const room = perDay - itemsOn(ideas, day).length
    if (!city || room <= 0) continue
    const pool = remaining.filter((i) => i.city.toLowerCase() === city.toLowerCase())
    if (pool.length === 0) continue

    const picked = [pool[0]]
    while (picked.length < room) {
      const rest = pool.filter((i) => !picked.includes(i))
      if (rest.length === 0) break
      const seed = picked[0]
      const near = seed.lat !== undefined && seed.lon !== undefined
      const next = near
        ? [...rest].sort((a, b) => dist(seed, a) - dist(seed, b))[0]
        : rest[0]
      picked.push(next)
    }
    for (const p of picked) remaining.splice(remaining.indexOf(p), 1)
    plan.set(day, picked.sort((a, b) => slot[a.category] - slot[b.category]))
  }
  return plan
}

const dist = (a: Idea, b: Idea) =>
  a.lat !== undefined && a.lon !== undefined && b.lat !== undefined && b.lon !== undefined
    ? distanceKm({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon })
    : 1e6
