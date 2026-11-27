import { distanceKm, geocodeCity, type Coords } from './geo'
import { bestPlace } from './locate'
import { category } from './constants'
import type { Category, Idea } from '../types'

export interface Fix {
  id: string
  ideaId: string
  kind: 'name' | 'category' | 'pin'
  title: string
  detail: string
  patch: Partial<Idea>
  // remove the saved pin (used when no better one could be found)
  clearPin?: boolean
}

const looksLikeAddress = (s: string) => /\d|japan|〒|[ぁ-んァ-ヶ一-龥]|\bcity\b|\bward\b|prefecture/i.test(s)

// "Cat Cafe Mocha Lounge Ikebukkuro East Store, サンケエビル 4F 1 Chome-22-5 Higashiikebukuro, Toshima City, Tokyo, Japan" is a name with its address stuck on.
export function cleanName(title: string) {
  const parts = title.split(',')
  if (parts.length < 2 || title.length < 45) return null
  const name = parts[0].trim()
  const rest = parts.slice(1).join(',').trim()
  if (name.length < 3 || !looksLikeAddress(rest)) return null
  return { name, address: rest }
}

const CATEGORY_WORDS: [Category, RegExp][] = [
  ['onsen', /\b(onsen|sento|hot spring)\b/i],
  ['nightlife', /\b(bar|pub|izakaya|nightclub|club|karaoke|bistro|whisky|sake)\b/i],
  ['food', /\b(cafe|café|coffee|kissa|ramen|sushi|tonkatsu|yakiniku|udon|soba|curry|bakery|restaurant|diner|dining|kitchen|tempura|okonomiyaki|takoyaki|gyoza|izakaya|brunch|dessert|sweets|pancake)\b/i],
  ['shopping', /\b(mall|shop|store|market|department|bic camera|yodobashi|don quijote|donki|daiso|uniqlo|outlet|arcade street)\b/i],
]

// What a place's name says it is, when it was saved as a generic sight or other.
export function guessCategory(title: string): Category | null {
  for (const [cat, re] of CATEGORY_WORDS) if (re.test(title)) return cat
  return null
}

// Looks over saved ideas for the things that went wrong earlier: addresses stuck on names, a category that does not fit what the
// place is, and pins that are nowhere near the city. Nothing is changed until the person applies the fixes.
export async function scanIdeas(ideas: Idea[], onProgress?: (done: number, total: number) => void): Promise<Fix[]> {
  const fixes: Fix[] = []
  const cityAt = new Map<string, Coords | null>()
  let done = 0
  for (const i of ideas) {
    const clean = cleanName(i.title)
    const name = clean?.name ?? i.title
    if (clean) {
      fixes.push({
        id: `${i.id}:name`,
        ideaId: i.id,
        kind: 'name',
        title: i.title.length > 70 ? `${i.title.slice(0, 70)}…` : i.title,
        detail: `Rename to “${clean.name}”${i.placeName ? '' : ' and keep the address in the place field'}`,
        patch: { title: clean.name, ...(i.placeName ? {} : { placeName: clean.address }) },
      })
    }
    const guess = i.category === 'other' || i.category === 'sight' ? guessCategory(name) : null
    if (guess && guess !== i.category) {
      fixes.push({ id: `${i.id}:category`, ideaId: i.id, kind: 'category', title: name, detail: `${category(i.category).label} → ${category(guess).label}`, patch: { category: guess } })
    }
    if (i.lat !== undefined && i.lon !== undefined && i.city) {
      if (!cityAt.has(i.city)) cityAt.set(i.city, await geocodeCity(i.city).catch(() => null))
      const centre = cityAt.get(i.city)
      if (centre) {
        const km = distanceKm(centre, { lat: i.lat, lon: i.lon })
        if (km > 60) {
          const hit = await bestPlace(name, i.city)
          fixes.push({
            id: `${i.id}:pin`,
            ideaId: i.id,
            kind: 'pin',
            title: name,
            detail: hit ? `Pin was ${Math.round(km)} km from ${i.city}. Move it to ${hit.name}${hit.address ? `, ${hit.address}` : ''}` : `Pin was ${Math.round(km)} km from ${i.city} and no better match was found. Remove the pin`,
            patch: hit ? { lat: hit.lat, lon: hit.lon, ...(i.placeName ? {} : { placeName: hit.address }) } : {},
            clearPin: !hit,
          })
          await new Promise((r) => setTimeout(r, 350))
        }
      }
    }
    onProgress?.(++done, ideas.length)
  }
  return fixes
}
