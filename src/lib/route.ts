import type { Idea, Stop } from '../types'

export const point = (i: Idea) => (i.lat !== undefined && i.lon !== undefined ? `${i.lat},${i.lon}` : [i.placeName || i.title, i.city].filter(Boolean).join(', '))

// Opens Google Maps directions from the hotel (if any) through the day's stops in order.
export type TravelMode = 'transit' | 'walking' | 'driving'

export function dayRouteUrl(items: Idea[], stop?: Stop, mode: TravelMode = 'transit') {
  const points = items.map(point)
  if (stop?.accommodation) points.unshift([stop.accommodation, stop.address, stop.city].filter(Boolean).join(', '))
  const limited = points.slice(0, 11)
  if (limited.length === 0) return null
  const url = new URL('https://www.google.com/maps/dir/')
  url.searchParams.set('api', '1')
  url.searchParams.set('destination', limited[limited.length - 1])
  if (limited.length > 1) url.searchParams.set('origin', limited[0])
  if (limited.length > 2) url.searchParams.set('waypoints', limited.slice(1, -1).join('|'))
  url.searchParams.set('travelmode', mode)
  return url.toString()
}
