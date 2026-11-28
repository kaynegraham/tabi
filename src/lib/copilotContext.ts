import { itemsOn } from './schedule'
import { fmtDay } from './dates'
import type { Flight, Idea, Stop, Tip, Train, Trip } from '../types'
import type { Weather } from './weather'

// A compact text picture of the trip for the copilot: the clock, today's plan, and the saved ideas.
export function copilotContext(o: { trip: Trip; ideas: Idea[]; stops: Stop[]; flights: Flight[]; today: string; city: string; weather?: Weather; here?: { lat: number; lon: number } | null; tips?: Tip[]; trains?: Train[] }) {
  const { trip, ideas, stops, flights, today, city, weather, here, tips = [], trains = [] } = o
  const clock = new Date().toLocaleString('en-AU', { timeZone: trip.timezone, weekday: 'long', hour: 'numeric', minute: '2-digit' })
  const line = (i: Idea) =>
    `- ${i.title} | ${i.city} | ${i.category} | ${i.priority}${i.scheduledDay ? ` | planned ${i.scheduledDay}${i.scheduledTime ? ' ' + i.scheduledTime : ''}` : ' | not scheduled'}${i.done ? ' | done' : ''}${i.notes ? ` | ${i.notes.slice(0, 80)}` : ''}`

  const parts = [
    `Trip: ${trip.name}, ${trip.startDate} to ${trip.endDate}, timezone ${trip.timezone}`,
    `Now: ${clock}. Today is ${fmtDay(today)}${city ? ` and the traveller is in ${city}` : ''}.`,
    weather ? `Weather today: high ${weather.hi}, low ${weather.lo}${weather.wet ? ', rain likely' : ''}.` : '',
    here ? `Traveller location: ${here.lat.toFixed(4)}, ${here.lon.toFixed(4)}.` : '',
    `Stays: ${stops.map((s) => `${s.city} ${s.startDate} to ${s.endDate}${s.accommodation ? ` (${s.accommodation})` : ''}`).join('; ') || 'none saved'}.`,
    flights.length ? `Flights: ${flights.map((f) => `${f.number} ${f.fromIata ?? ''}-${f.toIata ?? ''} ${f.date}`).join('; ')}.` : '',
    trains.length ? `Trains, buses and bookings: ${trains.map((t) => `${t.kind ?? 'train'} ${t.from} to ${t.to} ${t.date}${t.time ? ' ' + t.time : ''}${t.line ? ' ' + t.line : ''}${t.ref ? ' ref ' + t.ref : ''}`).join('; ')}.` : '',
    `Today's plan:\n${itemsOn(ideas, today).map(line).join('\n') || '(nothing planned)'}`,
    tips.length ? `Saved tips (the group's own notes): ${tips.slice(0, 40).map((t) => `${t.title} [${t.category}]`).join('; ')}.` : '',
    `Saved ideas:\n${ideas.slice(0, 90).map(line).join('\n') || '(none)'}`,
  ]
  return parts.filter(Boolean).join('\n')
}
