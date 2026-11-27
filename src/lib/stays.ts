import { diffDays } from './dates'
import type { Stop } from '../types'

// A stop with no accommodation of its own borrows it from the nearest stop in the same city that has one,
// so one Tokyo hotel entered once covers every Tokyo stop.
export function withStays(stops: Stop[]): Stop[] {
  return stops.map((s) => {
    if (s.accommodation) return s
    const donor = stops
      .filter((o) => o.id !== s.id && o.accommodation && o.city.toLowerCase() === s.city.toLowerCase())
      .sort((a, b) => Math.abs(diffDays(s.startDate, a.startDate)) - Math.abs(diffDays(s.startDate, b.startDate)))[0]
    return donor ? { ...s, accommodation: donor.accommodation, address: s.address || donor.address, bookingRef: s.bookingRef || donor.bookingRef } : s
  })
}

// Hotels you are paying for on a day: every stop whose nights cover it (so the Tokyo hotel you keep during a
// one-night Hakone trip still shows), plus the stop you are actually in that day (so a final checkout day shows).
export function staysOn(stops: Stop[], day: string, active?: Stop): Stop[] {
  const list = stops.filter((s) => s.accommodation && ((s.startDate <= day && day < s.endDate) || s.id === active?.id))
  const seen = new Set<string>()
  return list
    .sort((a, b) => Number(b.id === active?.id) - Number(a.id === active?.id))
    .filter((s) => {
      const key = `${s.accommodation}|${s.address ?? ''}`
      return seen.has(key) ? false : (seen.add(key), true)
    })
}
