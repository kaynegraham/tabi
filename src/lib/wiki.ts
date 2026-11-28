export interface WikiHit {
  title: string
  imageUrl?: string
  lat?: number
  lon?: number
}

interface Page {
  title: string
  index?: number
  thumbnail?: { source: string }
  coordinates?: { lat: number; lon: number }[]
}

async function query(lang: string, params: Record<string, string>, signal?: AbortSignal) {
  const url = new URL(`https://${lang}.wikipedia.org/w/api.php`)
  const all: Record<string, string> = {
    action: 'query',
    format: 'json',
    origin: '*',
    prop: 'pageimages|coordinates',
    piprop: 'thumbnail',
    pithumbsize: '640',
    pilimit: '50',
    colimit: '50',
    redirects: '1',
    ...params,
  }
  for (const [k, v] of Object.entries(all)) url.searchParams.set(k, v)
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Wikipedia ${res.status}`)
  return res.json()
}

const toHit = (p: Page): WikiHit => ({
  title: p.title,
  imageUrl: p.thumbnail?.source,
  lat: p.coordinates?.[0]?.lat,
  lon: p.coordinates?.[0]?.lon,
})

async function wikiSearch(q: string, signal?: AbortSignal): Promise<WikiHit[]> {
  const data = await query('en', { generator: 'search', gsrsearch: q, gsrlimit: '4' }, signal)
  const pages: Page[] = Object.values(data.query?.pages ?? {})
  return pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map(toHit)
}

const GENERIC = new Set(['food', 'with', 'from', 'send', 'visit', 'near', 'best', 'the', 'and', 'trip', 'shop', 'shopping', 'area', 'tour'])
const tokens = (s: string) =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 4 && !GENERIC.has(t))

// Finds the Wikipedia article for an idea, only trusting a hit whose title shares a word with the idea.
export async function findArticle(title: string, city: string, signal?: AbortSignal) {
  const wanted = tokens(title)
  if (wanted.length === 0) return null
  const hits = await wikiSearch(`${title} ${city}`, signal)
  return hits.find((h) => wanted.some((t) => h.title.toLowerCase().includes(t))) ?? null
}

export async function cityImage(city: string, signal?: AbortSignal) {
  const hits = await wikiSearch(city, signal)
  return hits.find((h) => h.imageUrl)?.imageUrl
}
