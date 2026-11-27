import { itemsOn } from './schedule'
import type { Flight, Idea, Stop, Trip } from '../types'

export interface SharedPlan {
  name: string
  startDate: string
  endDate: string
  days: { date: string; city: string; items: { title: string; time?: string; category: string; place?: string }[] }[]
  stays: { city: string; from: string; to: string; hotel?: string }[]
  flights: { number: string; from?: string; to?: string; date: string }[]
}

// What a read-only link shows: the plan, not money, photos, notes or who is on the trip.
export function sharedPlan(o: { trip: Trip; ideas: Idea[]; stops: Stop[]; flights: Flight[]; days: string[]; cityOn: (d: string) => string }): SharedPlan {
  const { trip, ideas, stops, flights, days, cityOn } = o
  return {
    name: trip.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    days: days.map((date) => ({
      date,
      city: cityOn(date),
      items: itemsOn(ideas, date).map((i) => ({ title: i.title, ...(i.scheduledTime ? { time: i.scheduledTime } : {}), category: i.category, ...(i.placeName ? { place: i.placeName } : {}) })),
    })),
    stays: stops.map((s) => ({ city: s.city, from: s.startDate, to: s.endDate, ...(s.accommodation ? { hotel: s.accommodation } : {}) })),
    flights: flights.map((f) => ({ number: f.number, ...(f.fromIata ? { from: f.fromIata } : {}), ...(f.toIata ? { to: f.toIata } : {}), date: f.date })),
  }
}
