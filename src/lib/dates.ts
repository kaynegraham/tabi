import type { Stop } from '../types'

const toUtc = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day)
}

export const todayIn = (timeZone: string) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export const diffDays = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 864e5)

export const addDays = (d: string, n: number) => new Date(toUtc(d) + n * 864e5).toISOString().slice(0, 10)

export const eachDay = (start: string, end: string) => {
  const out: string[] = []
  for (let i = 0; i <= diffDays(start, end) && i < 400; i++) out.push(addDays(start, i))
  return out
}

export const fmtDay = (d: string) =>
  new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(toUtc(d)))

export const fmtLong = (d: string) =>
  new Intl.DateTimeFormat('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(toUtc(d)))

// "2 to 8 Nov" or "28 Nov to 3 Dec", short enough for a small tile.
export const fmtShortRange = (a: string, b: string) => {
  const day = (d: string) => String(+d.slice(8, 10))
  const month = (d: string) => new Intl.DateTimeFormat('en-AU', { month: 'short', timeZone: 'UTC' }).format(new Date(toUtc(d)))
  if (a === b) return `${day(a)} ${month(a)}`
  return a.slice(5, 7) === b.slice(5, 7) ? `${day(a)}–${day(b)} ${month(b)}` : `${day(a)} ${month(a)} – ${day(b)} ${month(b)}`
}

export const fmtRange = (a: string, b: string) => (a === b ? fmtDay(a) : `${fmtDay(a)} to ${fmtDay(b)}`)

// Where stops overlap, the one that started most recently wins.
export const stopForDay = (stops: Stop[], day: string) => {
  let best: Stop | undefined
  for (const s of stops) {
    if (s.startDate <= day && day <= s.endDate && (!best || s.startDate >= best.startDate)) best = s
  }
  return best
}

// The calendar date (YYYY-MM-DD) a moment falls on in the given time zone.
export const dayOf = (ms: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
