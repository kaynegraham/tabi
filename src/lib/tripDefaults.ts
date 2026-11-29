import { country, homeCountry } from '../destinations/countries'
import { addDays } from './dates'

const HOME_KEY = 'tabi:home-currency'

// "China 2027", "Japan and Korea 2027", "Italy, France and Spain 2027"
export function suggestName(codes: string[], start: string, today: string): string {
  const names = codes.map((c) => country(c)?.name).filter((n): n is string => Boolean(n))
  if (!names.length) return ''
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  const year = (start || addDays(today, 60)).slice(0, 4)
  return `${list} ${year}`
}

// The first of next month, or the month after if next month starts within a week.
export function suggestedStart(today: string): string {
  const [y, m] = today.split('-').map(Number)
  const first = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1)).toISOString().slice(0, 10)
  const next = first(y, m)
  return addDays(today, 7) > next ? first(y, m + 1) : next
}

// The group's own currency: the last trip's, then the one picked before on this device, then where the device is.
export function guessHomeCurrency(recentTrips: { homeCurrency?: string }[] = []): string {
  const fromTrip = recentTrips.find((t) => t.homeCurrency)?.homeCurrency
  if (fromTrip) return fromTrip
  try {
    const saved = localStorage.getItem(HOME_KEY)
    if (saved) return saved
  } catch {
    // storage unavailable
  }
  return homeCountry()?.currency ?? 'AUD'
}

export function rememberHomeCurrency(code: string) {
  try {
    localStorage.setItem(HOME_KEY, code)
  } catch {
    // storage unavailable
  }
}
