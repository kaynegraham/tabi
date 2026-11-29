import { distanceKm, type Coords } from './geo'
import type { Photo } from '../types'

// Cameras with no GPS fix often write 0, 0, a spot in the Gulf of Guinea, so those photos would show up off Ghana.
export const realGps = (lat?: number, lon?: number): boolean =>
  typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(Math.abs(lat) < 0.5 && Math.abs(lon) < 0.5)

// A photo this far from everywhere else on the trip is probably wrong: a phone that kept an old position, or a bad import.
const FAR_KM = 1500

export interface PlaceIssue {
  photo: Photo
  kind: 'none' | 'far'
  km?: number
}

// The middle of a set of points, robust to a few strays (the median of each axis).
function middle(points: Coords[]): Coords | null {
  if (!points.length) return null
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  return { lat: mid(points.map((p) => p.lat)), lon: mid(points.map((p) => p.lon)) }
}

// Photos whose location looks wrong. `anchors` are places known to be on the trip (ideas, stays). Photos someone has
// already looked at and kept are left out.
export function placeIssues(photos: Photo[], anchors: Coords[]): PlaceIssue[] {
  const issues: PlaceIssue[] = []
  const located = photos.filter((p) => realGps(p.lat, p.lon))
  const centre = middle(located.map((p) => ({ lat: p.lat!, lon: p.lon! })))
  for (const p of photos) {
    if (p.placeChecked) continue
    if (p.noFix || (p.lat !== undefined && !realGps(p.lat, p.lon))) {
      issues.push({ photo: p, kind: 'none' })
      continue
    }
    if (p.lat === undefined || p.lon === undefined) continue
    const at = { lat: p.lat, lon: p.lon }
    const toAnchor = anchors.length ? Math.min(...anchors.map((a) => distanceKm(at, a))) : Infinity
    const toCentre = centre ? distanceKm(at, centre) : Infinity
    const km = Math.min(toAnchor, toCentre)
    // with too few photos and no anchors there is nothing to compare against
    if (km > FAR_KM && (anchors.length > 0 || located.length >= 5)) issues.push({ photo: p, kind: 'far', km: Math.round(km) })
  }
  return issues
}
