// Checks shared by every form. The limits match firestore.rules, so anything a form accepts the server accepts too.
export const LIMITS = {
  tripName: 200,
  title: 300,
  city: 120,
  placeName: 300,
  url: 2000,
  notes: 5000,
  dayNote: 2000,
  accommodation: 300,
  address: 500,
  bookingRef: 100,
  flightNotes: 2000,
  personName: 100,
  nick: 100,
  journal: 20000,
  packing: 300,
  phrase: 500,
  tipBody: 10000,
  caption: 2000,
  category: 60,
  short: 120,
} as const

export const MAX_AMOUNT = 1_000_000_000
export const MAX_TRIP_DAYS = 366

// Trims, folds runs of spaces inside a line and caps the length.
export const clean = (text: string, max: number) => text.trim().replace(/[ \t]+/g, ' ').slice(0, max)

export const isBlank = (text: string | undefined | null) => !text || !text.trim()

// Reads amounts the way people type them: "12,50" and "1.000,50" (comma decimals), "1,000.50", "¥5000", "$ 20".
// Returns null for anything that is not a positive, finite amount under a billion.
export function parseAmount(input: string): number | null {
  let s = input.replace(/[\s '’]/g, '').replace(/^[^\d.,-]+|[^\d.,]+$/g, '')
  if (!s || s.startsWith('-') || /[^\d.,]/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // whichever comes last is the decimal point
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    // a single comma followed by one or two digits is a decimal comma; otherwise commas group thousands
    const parts = s.split(',')
    s = parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : parts.join('')
  } else if (lastDot > -1 && s.split('.').length > 2) {
    // 1.000.000 is thousands
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n) || n <= 0 || n >= MAX_AMOUNT) return null
  return Math.round(n * 100) / 100
}

// http and https links only. A bare "example.com" gets https:// in front.
export function normalizeUrl(input: string): string | null {
  const s = input.trim()
  if (!s) return ''
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null
    return withScheme.length > LIMITS.url ? null : withScheme
  } catch {
    return null
  }
}

const DAY = 86_400_000
const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`)
export const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toTime(d)) && new Date(toTime(d)).toISOString().startsWith(d)

export const MAX_DAYS_BACK = 30
const shiftDays = (d: string, n: number) => new Date(toTime(d) + n * DAY).toISOString().slice(0, 10)
const todayUtc = () => new Date().toISOString().slice(0, 10)

// Why a trip's dates cannot be saved, or '' when they are fine. A new trip can start up to 30 days ago (it may already
// be under way); an existing one only has to have ended within the last year, so old trips can still be edited.
export function checkTripDates(start: string, end: string, today = todayUtc(), opts: { isNew?: boolean } = {}): string {
  if (!start || !end) return 'Pick a start and an end date.'
  if (!isDate(start) || !isDate(end)) return 'Those dates do not look right.'
  if (end < start) return 'The trip ends before it starts.'
  const days = (toTime(end) - toTime(start)) / DAY + 1
  if (days > MAX_TRIP_DAYS) return `Trips can be up to ${MAX_TRIP_DAYS} days. Split a longer one into two trips.`
  if (opts.isNew && start < shiftDays(today, -MAX_DAYS_BACK)) return `A new trip can start up to ${MAX_DAYS_BACK} days ago. Pick a later start.`
  if (toTime(end) < toTime(today) - 365 * DAY) return 'That trip ended more than a year ago.'
  if (toTime(start) > toTime(today) + 10 * 365 * DAY) return 'That is more than ten years away.'
  return ''
}

// A gentle note for very long trips, which are allowed but often a mistyped year.
export function longTripNote(start: string, end: string): string {
  if (!isDate(start) || !isDate(end) || end < start) return ''
  const days = (toTime(end) - toTime(start)) / DAY + 1
  return days > 90 ? `That's a long one: ${days} days. Check the end date if that's not right.` : ''
}

// Earliest and latest dates the trip date pickers offer. New trips start no more than 30 days back.
export function tripDateBounds(today = todayUtc(), opts: { isNew?: boolean } = {}) {
  return { min: shiftDays(today, opts.isNew ? -MAX_DAYS_BACK : -365), max: shiftDays(today, 10 * 365) }
}

// Why an arrival cannot come before its departure, or ''. Times are HH:MM and optional.
export function checkArrival(depDate: string, depTime: string | undefined, arrDate: string | undefined, arrTime: string | undefined): string {
  const arriveOn = arrDate || depDate
  if (!depDate || !arriveOn) return ''
  if (arriveOn < depDate) return 'It arrives before it leaves.'
  if (arriveOn === depDate && depTime && arrTime && arrTime < depTime) return 'It arrives before it leaves. If it gets in the next day, set the arrival date.'
  return ''
}


// "9:5", "930", "21.30" and "9pm" become HH:MM; anything else is null.
export function parseTime(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/\s+/g, '')
  const m = s.match(/^(\d{1,2})(?:[:.h]?(\d{2}))?(am|pm)?$/)
  if (!m) return null
  let h = Number(m[1])
  const min = Number(m[2] ?? 0)
  if (m[3]) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (m[3] === 'pm' ? 12 : 0)
  }
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}
