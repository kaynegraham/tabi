import { country, countryForZone, type Country } from './countries'
import type { DestinationPack } from './types'
import type { Pair } from '../lib/money'
import japan from './jp'

// Add a country by creating src/destinations/<code>/index.ts and listing it here.
const PACKS: Record<string, DestinationPack> = {
  JP: japan,
}

interface TripPlace {
  country?: string
  countries?: string[]
  timezone: string
  currency?: string
  homeCurrency?: string
}

// Trips made before destinations existed have no country, so it is worked out from the trip's time zone.
export const countryCode = (t: TripPlace) => t.country || countryForZone(t.timezone)

// Every country on the trip, main one first. Trips with one destination only have `country`.
export function countryCodes(t: TripPlace): string[] {
  const list = t.countries?.length ? t.countries : [countryCode(t)]
  return [...new Set(list.filter((c): c is string => Boolean(c)).map((c) => c.toUpperCase()))]
}

// The pack comes from the first country on the trip that has one, so a China and Japan trip still gets the Japan extras.
export function destination(t: TripPlace): { code?: string; country?: Country; countries: Country[]; pack: DestinationPack | null } {
  const codes = countryCodes(t)
  const code = codes[0]
  const packCode = codes.find((c) => PACKS[c])
  return {
    code,
    country: country(code),
    countries: codes.map((c) => country(c)).filter((c): c is Country => Boolean(c)),
    pack: (packCode && PACKS[packCode]) || null,
  }
}

// Early trips were all priced in yen and Australian dollars, so those stay the defaults when nothing is set.
export function currencies(t: TripPlace): Pair {
  const home = t.homeCurrency || 'AUD'
  return { home, local: t.currency || country(countryCode(t))?.currency || home }
}

