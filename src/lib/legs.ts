import { distanceKm, fmtDistance } from './geo'
import type { Idea } from '../types'

const has = (i: Idea) => i.lat !== undefined && i.lon !== undefined

// Rough travel time between two saved places: on foot when close, otherwise by train or taxi.
export function leg(a: Idea, b: Idea): { km: number; text: string; suspect?: boolean } | null {
  if (!has(a) || !has(b)) return null
  const straight = distanceKm({ lat: a.lat!, lon: a.lon! }, { lat: b.lat!, lon: b.lon! })
  const km = straight * 1.25
  // two places in the same city cannot be this far apart: one of the pins is almost certainly in the wrong spot
  if (a.city && a.city === b.city && straight > 30) return { km, text: `pins ${Math.round(straight)} km apart`, suspect: true }
  if (km < 0.15) return { km, text: 'next door' }
  if (km < 1.8) return { km, text: `${Math.max(1, Math.round((km / 4.8) * 60))} min walk` }
  return { km, text: `about ${Math.max(5, Math.round((km / 22) * 60) + 8)} min by train or taxi` }
}

export function daySummary(items: Idea[]) {
  let km = 0
  let legs = 0
  for (let n = 1; n < items.length; n++) {
    const l = leg(items[n - 1], items[n])
    if (l && !l.suspect) {
      km += l.km
      legs++
    }
  }
  const big = items.filter((i) => i.priority === 'must').length
  const mid = items.filter((i) => i.priority === 'keen').length
  const small = items.length - big - mid
  const tiers = [big && `${big} big`, mid && `${mid} medium`, small && `${small} small`].filter(Boolean).join(' · ')
  if (items.length === 0) return ''
  return `${tiers}${legs > 0 ? ` · ${fmtDistance(km)} between them` : ''}`
}

// Which of two stops on either side of a suspicious hop is the one whose pin is off: the one that is far from both its neighbours.
export function culprit(items: Idea[], n: number) {
  if (items[n + 1] && leg(items[n], items[n + 1])?.suspect) return items[n]
  if (n - 2 >= 0 && leg(items[n - 2], items[n - 1])?.suspect) return items[n - 1]
  return items[n]
}
