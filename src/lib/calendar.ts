import { arrAt, clock, depAt } from './flights'
import type { Flight, Idea, Stop, Trip } from '../types'

// One neutral list of calendar events, turned into either an .ics file or Google Calendar API calls.
export interface CalEvent {
  id: string
  title: string
  description?: string
  location?: string
  start: { date: string; time?: string; tz?: string }
  // exclusive end date, for all-day events only
  end?: string
  // for events that end in another time zone (flights)
  endAt?: { date: string; time: string; tz: string }
  minutes?: number
  // popups this many minutes before the start
  reminders?: number[]
}

const DAY = 864e5
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
const plusDays = (d: string, n: number) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10)

const stopFor = (stops: Stop[], day: string) => {
  let best: Stop | undefined
  for (const s of stops) if (s.startDate <= day && day <= s.endDate && (!best || s.startDate >= best.startDate)) best = s
  return best
}

export function tripEvents(trip: Trip, ideas: Idea[], stops: Stop[], flights: Flight[] = []): CalEvent[] {
  const events: CalEvent[] = []

  for (const s of stops) {
    if (!s.accommodation) continue
    events.push({
      id: `stop-${s.id}`,
      title: `Stay: ${s.accommodation}`,
      description: s.bookingRef ? `Booking ref ${s.bookingRef}` : undefined,
      location: [s.address, s.city].filter(Boolean).join(', ') || undefined,
      start: { date: s.startDate },
      end: plusDays(s.endDate, 1),
    })
  }

  // A morning event per day with something planned: its popup is the 8am reminder.
  const days = [...new Set(ideas.filter((i) => i.scheduledDay).map((i) => i.scheduledDay!))].sort()
  for (const day of days) {
    const items = ideas.filter((i) => i.scheduledDay === day).sort((a, b) => a.order - b.order)
    const n = Math.round((utc(day) - utc(trip.startDate)) / DAY) + 1
    const city = stopFor(stops, day)?.city
    events.push({
      id: `day-${day}`,
      title: `Day ${n}${city ? ` in ${city}` : ''}: ${items.length} planned`,
      description: items.map((i) => `• ${i.scheduledTime ? i.scheduledTime + ' ' : ''}${i.title}`).join('\n'),
      start: { date: day, time: '08:00' },
      minutes: 15,
      reminders: [0],
    })
  }

  for (const i of ideas) {
    if (!i.scheduledDay || !i.scheduledTime) continue
    events.push({
      id: `idea-${i.id}`,
      title: i.title,
      description: i.notes || undefined,
      location: [i.placeName, i.city].filter(Boolean).join(', ') || undefined,
      start: { date: i.scheduledDay, time: i.scheduledTime },
      minutes: 120,
      reminders: [30],
    })
  }

  for (const f of flights) {
    const route = [f.fromIata, f.toIata].filter(Boolean).join(' → ')
    const title = `✈ ${f.number}${route ? ` ${route}` : ''}`
    const lines = [
      f.status && `Status: ${f.status}`,
      f.depTerminal || f.depGate ? `Departs: ${[f.depTerminal && `terminal ${f.depTerminal}`, f.depGate && `gate ${f.depGate}`].filter(Boolean).join(', ')}` : '',
      f.arrTerminal || f.arrBaggage ? `Arrives: ${[f.arrTerminal && `terminal ${f.arrTerminal}`, f.arrBaggage && `belt ${f.arrBaggage}`].filter(Boolean).join(', ')}` : '',
      f.bookingRef && `Booking ref ${f.bookingRef}`,
      [f.airline, f.aircraft].filter(Boolean).join(' · '),
      f.notes,
    ].filter(Boolean)
    const dep = depAt(f)
    const arr = arrAt(f)
    const base = { id: `flight-${f.id}`, title, description: lines.join('\n') || undefined, location: f.fromCity ? `${f.fromCity}${f.fromIata ? ` (${f.fromIata})` : ''}` : undefined }
    if (dep && f.fromTz && arr && f.toTz) {
      events.push({ ...base, start: { date: dep.slice(0, 10), time: clock(dep), tz: f.fromTz }, endAt: { date: arr.slice(0, 10), time: clock(arr), tz: f.toTz }, reminders: [1440, 180] })
    } else {
      events.push({ ...base, start: { date: f.date }, end: plusDays(f.date, 1) })
    }
  }
  return events
}

// ---- .ics

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const compact = (d: string) => d.replace(/-/g, '')

const fold = (line: string) => {
  const enc = new TextEncoder()
  const out: string[] = []
  let rest = line
  while (enc.encode(rest).length > 74) {
    let cut = 74
    while (enc.encode(rest.slice(0, cut)).length > 74) cut--
    out.push(rest.slice(0, cut))
    rest = ' ' + rest.slice(cut)
  }
  out.push(rest)
  return out.join('\r\n')
}

function tripCalendar(trip: Trip, ideas: Idea[], stops: Stop[], flights: Flight[] = []) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tabi//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(trip.name)}`, `X-WR-TIMEZONE:${trip.timezone}`]

  for (const e of tripEvents(trip, ideas, stops, flights)) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@tabi`, `DTSTAMP:${stamp}`)
    if (e.start.time && e.endAt) {
      lines.push(
        `DTSTART;TZID=${e.start.tz ?? trip.timezone}:${compact(e.start.date)}T${e.start.time.replace(':', '')}00`,
        `DTEND;TZID=${e.endAt.tz}:${compact(e.endAt.date)}T${e.endAt.time.replace(':', '')}00`,
      )
    } else if (e.start.time) {
      lines.push(`DTSTART;TZID=${e.start.tz ?? trip.timezone}:${compact(e.start.date)}T${e.start.time.replace(':', '')}00`, `DURATION:PT${e.minutes ?? 60}M`)
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(e.start.date)}`, `DTEND;VALUE=DATE:${compact(e.end ?? plusDays(e.start.date, 1))}`, 'TRANSP:TRANSPARENT')
    }
    lines.push(`SUMMARY:${esc(e.title)}`)
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`)
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`)
    for (const m of e.reminders ?? []) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${m === 0 ? 'PT0S' : `-PT${m}M`}`, 'END:VALARM')
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadCalendar(trip: Trip, ideas: Idea[], stops: Stop[], flights: Flight[] = []) {
  const blob = new Blob([tripCalendar(trip, ideas, stops, flights)], { type: 'text/calendar' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${trip.name.replace(/[^\w]+/g, '-')}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
