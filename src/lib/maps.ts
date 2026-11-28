import type { Idea } from '../types'

export const searchUrl = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`

export const mapsLink = (i: Pick<Idea, 'mapsUrl' | 'placeName' | 'title' | 'city'>) =>
  i.mapsUrl || searchUrl([i.placeName || i.title, i.city].filter(Boolean).join(', '))

export const looksLikeUrl = (s: string) => /^https?:\/\//i.test(s.trim())

// What can be read straight out of a Google Maps address: the place name and, when present, its coordinates.
export function parseMapsUrl(raw: string): { name?: string; lat?: number; lon?: number } {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return {}
  }
  const out: { name?: string; lat?: number; lon?: number } = {}
  const place = /\/maps\/place\/([^/@?]+)/.exec(url.pathname)
  const q = url.searchParams.get('q') ?? url.searchParams.get('query')
  // a q that is coordinates or an internal id (place_id:…, ftid:…) is not a name
  const text = place ? place[1] : q && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(q) && !/^(place_id|ftid|cid|fid)[:=]/i.test(q) ? q : ''
  if (text) {
    try {
      out.name = decodeURIComponent(text.replace(/\+/g, ' ')).trim()
    } catch {
      out.name = text.replace(/\+/g, ' ').trim()
    }
  }
  // ?q=35.66,139.70 or ?ll=35.66,139.70 is just a point
  const point = /^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/.exec(url.searchParams.get('q') ?? url.searchParams.get('ll') ?? url.searchParams.get('query') ?? '')
  if (point) {
    out.lat = Number(point[1])
    out.lon = Number(point[2])
  }
  const exact = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(url.href) ?? /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(url.pathname)
  if (exact) {
    out.lat = Number(exact[1])
    out.lon = Number(exact[2])
  }
  return out
}

const MAPS_HOST = /^(?:maps\.app\.goo\.gl|goo\.gl|share\.google|g\.co|(?:www\.|maps\.)?google\.[a-z.]+|maps\.apple\.com)$/i

// A Google Maps link anywhere in pasted text. Sharing a place from the Google Maps app copies something like
// "Shibuya Sky https://maps.app.goo.gl/abc", so the link is often not at the start.
export function findMapsUrl(text: string): { url: string; before: string } | null {
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = m[0].replace(/[).,;!?]+$/, '')
    try {
      const u = new URL(url)
      const ok = MAPS_HOST.test(u.hostname) && (!/^(?:www\.)?google\./i.test(u.hostname) || /^\/maps/i.test(u.pathname) || u.hostname.startsWith('maps.'))
      if (!ok && !/^(?:maps\.app\.goo\.gl|goo\.gl|share\.google|g\.co|maps\.apple\.com)$/i.test(u.hostname)) continue
      return { url, before: text.slice(0, m.index).trim() }
    } catch {
      // not a link after all
    }
  }
  return null
}

// The place name out of the text a share sheet puts in front of the link: the first line or part before a dash, dot or comma list.
export const nameFromShare = (before: string) =>
  before
    .split(/\n| - | – | — | · /)[0]
    .replace(/^["“]|["”]$/g, '')
    .trim()
    .slice(0, 120)

export interface ResolvedLink {
  name?: string
  lat?: number
  lon?: number
  image?: string
  url: string
}

// Follows a (possibly shortened) maps link through our own server and reads what the final address says.
export async function resolveMapsLink(url: string, signal?: AbortSignal): Promise<ResolvedLink> {
  const out: ResolvedLink = { ...parseMapsUrl(url), url }
  try {
    const { apiFetch } = await import('./api')
    const res = await apiFetch(`/api/preview?url=${encodeURIComponent(url)}`, { signal })
    if (!res.ok) return out
    const p = (await res.json()) as { title?: string; image?: string; url?: string }
    const read = p.url ? parseMapsUrl(p.url) : {}
    const title = (p.title ?? '').split(/\s[|·–—-]\s/)[0].trim()
    return {
      url: p.url || url,
      name: out.name ?? read.name ?? (title && !/^google maps$/i.test(title) ? title : undefined),
      lat: out.lat ?? read.lat,
      lon: out.lon ?? read.lon,
      image: p.image || undefined,
    }
  } catch (e) {
    if (signal?.aborted) throw e
    return out
  }
}
