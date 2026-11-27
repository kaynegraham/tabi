// Shared by the /api/discover function and the browser fallback, so it has no runtime imports.
import type { Category } from '../../src/types'

export interface Discovery {
  key: string
  name: string
  kind: string
  category: Category
  lat: number
  lon: number
  imageUrl?: string
  // street address, for results that come from map data rather than Wikipedia
  address?: string
}

interface Page {
  pageid: number
  title: string
  index: number
  description?: string
  thumbnail?: { source: string }
  coordinates?: { lat: number; lon: number }[]
}

// What to look for, as Wikipedia search words, and the app category each kind of place belongs to.
export const WIKI_KINDS = {
  highlights: 'temple OR shrine OR castle OR palace OR garden OR park OR museum OR tower OR market OR bridge OR mountain OR waterfall OR aquarium OR zoo OR "theme park" OR observatory OR "shopping street" OR district OR "hot spring" OR landmark OR gate OR beach OR lake',
  religious: 'temple OR shrine OR "Buddhist temple" OR "Shinto shrine" OR church OR mosque',
  castles: 'castle OR palace OR fortress OR mansion OR "historic house"',
  culture: 'museum OR gallery OR "art museum" OR theatre OR library',
  views: 'tower OR observatory OR skyscraper OR viewpoint OR "observation deck" OR bridge',
  parks: 'park OR garden OR "botanical garden"',
  mountains: 'mountain OR volcano OR peak OR hill OR trail OR "hiking trail"',
  water: 'lake OR waterfall OR beach OR coast OR bay OR island',
  shopping: 'market OR "shopping street" OR "shopping district" OR "department store" OR arcade',
  onsen: '"hot spring" OR onsen OR spa OR bathhouse',
  family: 'zoo OR aquarium OR "theme park" OR "amusement park"',
} as const

export type WikiKind = keyof typeof WIKI_KINDS
export const isWikiKind = (k: string): k is WikiKind => k in WIKI_KINDS

// Administrative areas and things that are not somewhere you visit.
const SKIP =
  /\b(ward|prefecture|municipality|village|capital|station|university|college|school|company|corporation|battle|incident|rebellion|diocese|river|railway|line|expressway|highway|clan|period|born|politician)\b|^(city|town|special city|designated city|core city)\b|\b(city|town) in\b/i

const categoryOf = (d: string, fallback: Category): Category => {
  if (/hot spring|onsen/i.test(d)) return 'onsen'
  if (/mountain|volcano|peak|hill|trail/i.test(d)) return 'hike'
  if (/market|shopping|street|mall|department store/i.test(d)) return 'shopping'
  return fallback
}

// Wikipedia's search ranks notable articles first and can filter by distance from a point.
export const wikiUrl = (lat: number, lon: number, kind: WikiKind = 'highlights') => {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  const params: Record<string, string> = {
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrsearch: `nearcoord:12km,${lat},${lon} (${WIKI_KINDS[kind]})`,
    gsrnamespace: '0',
    gsrlimit: '60',
    prop: 'pageimages|description|coordinates',
    piprop: 'thumbnail',
    pithumbsize: '400',
    pilimit: '60',
    colimit: '60',
  }
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return url
}

export function shape(data: { query?: { pages?: Record<string, Page> } }, city: string, fallback: Category = 'sight'): Discovery[] {
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => a.index - b.index)
  const out: Discovery[] = []
  for (const p of pages) {
    const desc = p.description ?? ''
    const at = p.coordinates?.[0]
    if (!at || !desc || SKIP.test(desc) || p.title.toLowerCase() === city.toLowerCase()) continue
    out.push({
      key: String(p.pageid),
      name: p.title.replace(/,\s.*$/, ''),
      kind: desc.replace(/^./, (ch) => ch.toUpperCase()),
      category: categoryOf(desc, fallback),
      lat: at.lat,
      lon: at.lon,
      imageUrl: p.thumbnail?.source,
    })
  }
  return out.slice(0, 40)
}
