import type { Train, TransportKind } from '../types'

export const KINDS: { value: TransportKind; label: string; icon: string }[] = [
  { value: 'train', label: 'Train', icon: '🚆' },
  { value: 'bus', label: 'Bus', icon: '🚌' },
  { value: 'ferry', label: 'Ferry', icon: '⛴️' },
  { value: 'taxi', label: 'Taxi', icon: '🚕' },
  { value: 'other', label: 'Other', icon: '🎫' },
]
export const kindOf = (t: Pick<Train, 'kind'>) => KINDS.find((k) => k.value === (t.kind ?? 'train')) ?? KINDS[0]

const at = (t: Train, to?: boolean) => {
  const lat = to ? t.toLat : t.fromLat
  const lon = to ? t.toLon : t.fromLon
  return lat !== undefined && lon !== undefined ? `${lat},${lon}` : encodeURIComponent(to ? t.to : t.from)
}

// Google Maps transit directions between the two ends, which knows the real Japanese timetables.
export const directionsUrl = (t: Train) => {
  const mode = t.kind === 'taxi' ? 'driving' : 'transit'
  return `https://www.google.com/maps/dir/?api=1&origin=${at(t)}&destination=${at(t, true)}&travelmode=${mode}`
}

// The moment YYYY-MM-DD HH:MM happens in a time zone, as epoch milliseconds.
export function epochIn(timeZone: string, date: string, time: string) {
  const guess = Date.parse(`${date}T${time || '00:00'}:00Z`)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(guess))
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`)
  return guess - (shown - guess)
}

export function untilText(ms: number) {
  const min = Math.round(ms / 60000)
  if (min < 1) return 'now'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ${min % 60 ? `${min % 60} min` : ''}`.trim()
  return `${Math.floor(h / 24)} d ${h % 24} h`
}

const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n')

export function icsFor(t: Train, timeZone: string) {
  const start = epochIn(timeZone, t.date, t.time)
  const end = t.arrive ? epochIn(timeZone, t.date, t.arrive) : start + 3600_000
  const body = [t.line, t.seats && `Seats ${t.seats}`, t.platform && `Platform ${t.platform}`, t.ref && `Booking ${t.ref}`, t.notes].filter(Boolean).join('\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tabi//EN',
    'BEGIN:VEVENT',
    `UID:${t.id}@tabi`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end > start ? end : start + 3600_000)}`,
    `SUMMARY:${esc(`${kindOf(t).icon} ${t.from} → ${t.to}`)}`,
    `DESCRIPTION:${esc(body)}`,
    `LOCATION:${esc(t.from)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

export function downloadIcs(t: Train, timeZone: string) {
  const url = URL.createObjectURL(new Blob([icsFor(t, timeZone)], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${t.from}-${t.to}.ics`.replace(/\s+/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
