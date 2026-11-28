import { distanceKm, geocodeCity, type Coords } from './geo'
import { searchPlaces } from './places'
import { editIdea } from './db'
import type { Idea } from '../types'

// Words that describe a kind of place rather than which one, so sharing them proves nothing.
const GENERIC = new Set(['ramen', 'sushi', 'cafe', 'coffee', 'restaurant', 'shop', 'store', 'station', 'park', 'garden', 'gardens', 'temple', 'shrine', 'museum', 'tower', 'hotel', 'market', 'street', 'bar', 'izakaya', 'udon', 'soba', 'curry', 'bakery', 'mall', 'center', 'centre', 'plaza', 'house', 'tokyo', 'japan', 'kyoto', 'osaka'])
const tokens = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 4)
const distinct = (s: string) => tokens(s).filter((t) => !GENERIC.has(t))

// A result counts when it shares a word that actually names the place (or, for names made only of common words, all of them),
// and it is near the city it was meant for. Searching "Ramen Shizuku" must not land on some other ramen shop across the country.
function accept(title: string, r: { name: string; lat: number; lon: number }, near?: Coords) {
  if (near && distanceKm(near, { lat: r.lat, lon: r.lon }) > 60) return false
  const want = distinct(title)
  const got = tokens(r.name)
  if (want.length > 0) return want.some((t) => got.includes(t))
  const all = tokens(title)
  return all.length > 0 && all.every((t) => got.includes(t))
}

// The map result that best matches what someone typed, or null. Accepts a result only when its name shares a word.
export async function bestPlace(title: string, city: string) {
  try {
    const bias = (await geocodeCity(city)) ?? undefined
    return (await searchPlaces(title, bias)).find((r) => accept(title, r, bias)) ?? null
  } catch {
    return null
  }
}

// Finds a pin for ideas that have none, by searching the map near their city. Only accepts a result whose
// name shares a word with the idea, so a wrong pin is rarer than a missing one.
export async function locateIdeas(tripId: string, ideas: Idea[], onProgress?: (done: number, total: number) => void) {
  let found = 0
  let done = 0
  for (const i of ideas) {
    try {
      const bias = (await geocodeCity(i.city)) ?? undefined
      const results = await searchPlaces(i.title, bias)
      const hit = results.find((r) => accept(i.title, r, bias))
      if (hit) {
        editIdea(tripId, i.id, { lat: hit.lat, lon: hit.lon, ...(i.placeName ? {} : { placeName: hit.address }) })
        found++
      }
    } catch {
      // offline or busy: leave it for next time
    }
    onProgress?.(++done, ideas.length)
    await new Promise((r) => setTimeout(r, 400))
  }
  return found
}
