import type { Stop } from '../types'

export interface Segment {
  city: string
  stopId: string | null
  start: string
  end: string
  days: number
}

// The route as it plays out day by day: consecutive days spent in the same stop are merged, so a stop
// that contains another one (Tokyo 11-17 with Hakone 15-16 inside) shows as Tokyo, Hakone, Tokyo.
export function routeSegments(days: string[], stopOn: (d: string) => Stop | undefined): Segment[] {
  const out: Segment[] = []
  for (const d of days) {
    const s = stopOn(d)
    const id = s?.id ?? null
    const last = out[out.length - 1]
    if (last && last.stopId === id) {
      last.end = d
      last.days++
    } else out.push({ city: s?.city ?? '', stopId: id, start: d, end: d, days: 1 })
  }
  return out
}
