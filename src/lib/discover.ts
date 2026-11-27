import { geocodeCity } from './geo'
import { apiFetch } from './api'
import { searchAround } from './places'
import { findPreset } from './discoverGroups'
import { shape, wikiUrl, type Discovery } from '../../api/_lib/discover-core'

export type { Discovery }

// Asks our own server first (cached, polite to Wikipedia). If there is no server function (local dev), or it
// is down, falls back to asking Wikipedia straight from the browser.
async function highlights(city: string, kind: Parameters<typeof wikiUrl>[2], category: string, signal?: AbortSignal): Promise<Discovery[]> {
  try {
    const res = await apiFetch(`/api/discover?city=${encodeURIComponent(city)}&kind=${kind}&category=${category}`, { signal })
    if (res.ok && (res.headers.get('content-type') ?? '').includes('json')) return ((await res.json()) as { items: Discovery[] }).items
  } catch (e) {
    if (signal?.aborted) throw e
  }

  const c = await geocodeCity(city, signal)
  if (!c) return []
  const res = await fetch(wikiUrl(c.lat, c.lon, kind), { signal })
  if (!res.ok) throw new Error(res.status === 429 ? 'Wikipedia is busy, try again in a minute' : `Wikipedia answered ${res.status}`)
  return shape(await res.json(), city, category as never)
}

// One of the ready-made filters (Ramen, Temples & shrines, Parking areas…).
export async function discoverPreset(city: string, presetId: string, signal?: AbortSignal): Promise<Discovery[]> {
  const preset = findPreset(presetId)
  if (!preset) return []
  if ('wiki' in preset) return highlights(city, preset.wiki, preset.category, signal)
  return nearby(city, preset.query, { tag: preset.tag, wide: preset.wide, category: preset.category }, signal)
}

// Whatever the user typed: a dish, a shop, a place name.
export async function discoverSearch(city: string, text: string, signal?: AbortSignal): Promise<Discovery[]> {
  return nearby(city, text, { wide: true }, signal)
}

async function nearby(city: string, q: string, opts: { tag?: string; wide?: boolean; category?: Discovery['category'] }, signal?: AbortSignal) {
  const c = await geocodeCity(city, signal)
  if (!c) return []
  const found = await searchAround(q, c, { ...opts, signal })
  return found.map((f): Discovery => ({ key: f.key, name: f.name, kind: f.kind, category: f.category, lat: f.lat, lon: f.lon, address: f.address }))
}

// kept for callers that want the default list
