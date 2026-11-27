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
  timezone: string
  currency?: string
  homeCurrency?: string
}

// Trips made before destinations existed have no country, so it is worked out from the trip's time zone.
export const countryCode = (t: TripPlace) => t.country || countryForZone(t.timezone)

export function destination(t: TripPlace): { code?: string; country?: Country; pack: DestinationPack | null } {
  const code = countryCode(t)
  return { code, country: country(code), pack: (code && PACKS[code]) || null }
}

// Early trips were all priced in yen and Australian dollars, so those stay the defaults when nothing is set.
export function currencies(t: TripPlace): Pair {
  const home = t.homeCurrency || 'AUD'
  return { home, local: t.currency || country(countryCode(t))?.currency || home }
}

export const packFor = (code?: string) => (code ? PACKS[code] ?? null : null)
