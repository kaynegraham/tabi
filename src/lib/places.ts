import type { Category } from '../types'

import { cached, geocodeCity, remember, type Coords } from './geo'

export interface Place {
  name: string
  address: string
  admin: string[]
  lat: number
  lon: number
  category: Category
}

function guessCategory(key = '', value = '', name = ''): Category {
  if (/onsen|hot spring|sento|温泉/i.test(name) || value === 'public_bath') return 'onsen'
  if (key === 'amenity') {
    if (['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream', 'biergarten'].includes(value)) return 'food'
    if (['bar', 'pub', 'nightclub'].includes(value)) return 'nightlife'
    if (value === 'place_of_worship') return 'sight'
  }
  if (key === 'highway' && ['services', 'rest_area'].includes(value)) return 'cars'
  if (key === 'shop') return 'shopping'
  if (key === 'natural') return ['peak', 'volcano', 'ridge'].includes(value) ? 'hike' : 'sight'
  if (key === 'route' && value === 'hiking') return 'hike'
  if (['tourism', 'historic', 'leisure'].includes(key)) return 'sight'
  return 'other'
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: Record<string, string | undefined>
}

export async function searchPlaces(q: string, bias?: { lat: number; lon: number }, signal?: AbortSignal): Promise<Place[]> {
  const url = new URL('https://photon.komoot.io/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '6')
  url.searchParams.set('lang', 'en')
  if (bias) {
    url.searchParams.set('lat', String(bias.lat))
    url.searchParams.set('lon', String(bias.lon))
    url.searchParams.set('location_bias_scale', '0.4')
  }
  const res = await fetch(url, { signal })
  if (!res.ok) return []
  const data = (await res.json()) as { features: PhotonFeature[] }
  return data.features
    .filter((f) => f.properties.name)
    .map((f) => {
      const p = f.properties
      const street = [p.housenumber, p.street].filter(Boolean).join(' ')
      return {
        name: p.name!,
        address: [street, p.district, p.city ?? p.county, p.state].filter(Boolean).join(', '),
        admin: [p.city, p.county, p.state, p.district].filter((x): x is string => Boolean(x)),
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        category: guessCategory(p.osm_key, p.osm_value, p.name),
      }
    })
}

export interface Around {
  key: string
  name: string
  kind: string
  category: Category
  lat: number
  lon: number
  address: string
}

// Car parks and ordinary roads match searches by name but are never what someone is looking for.
const NOISE = (key = '', value = '') =>
  (key === 'amenity' && ['parking', 'bicycle_parking', 'parking_space', 'motorcycle_parking'].includes(value)) ||
  (key === 'highway' && !['rest_area', 'services'].includes(value)) ||
  key === 'railway' ||
  key === 'public_transport'

const pretty = (v = '') => v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

// Named places matching a search near a point, from OpenStreetMap (no photos or ratings exist for these).
export async function searchAround(
  q: string,
  center: { lat: number; lon: number },
  opts: { tag?: string; wide?: boolean; category?: Category; signal?: AbortSignal } = {},
): Promise<Around[]> {
  const url = new URL('https://photon.komoot.io/api/')
  url.searchParams.set('q', q)
  url.searchParams.set('limit', '25')
  url.searchParams.set('lang', 'en')
  url.searchParams.set('lat', String(center.lat))
  url.searchParams.set('lon', String(center.lon))
  url.searchParams.set('location_bias_scale', '0.5')
  const dLat = opts.wide ? 0.45 : 0.18
  const dLon = opts.wide ? 0.55 : 0.22
  url.searchParams.set('bbox', [center.lon - dLon, center.lat - dLat, center.lon + dLon, center.lat + dLat].join(','))
  // a comma separated list means any of these tags
  for (const t of (opts.tag ?? '').split(',').filter(Boolean)) url.searchParams.append('osm_tag', t)

  const res = await fetch(url, { signal: opts.signal })
  if (!res.ok) throw new Error(res.status === 429 ? 'The map search is busy, try again in a minute' : `Map search answered ${res.status}`)
  const data = (await res.json()) as { features: (PhotonFeature & { properties: Record<string, string | number | undefined> })[] }

  const seen = new Set<string>()
  const out: Around[] = []
  for (const f of data.features) {
    const p = f.properties as Record<string, string | undefined>
    if (!p.name || NOISE(p.osm_key, p.osm_value)) continue
    const [lon, lat] = f.geometry.coordinates
    const dupe = `${p.name.toLowerCase()}|${lat.toFixed(4)}|${lon.toFixed(4)}`
    if (seen.has(dupe)) continue
    seen.add(dupe)
    const street = [p.housenumber, p.street].filter(Boolean).join(' ')
    out.push({
      key: `${p.osm_type}${p.osm_id}`,
      name: p.name,
      kind: [pretty(p.osm_value), p.district ?? p.city].filter(Boolean).join(' · '),
      category: opts.category && opts.category !== 'other' ? opts.category : guessCategory(p.osm_key, p.osm_value, p.name),
      lat,
      lon,
      address: [street, p.district, p.city ?? p.county].filter(Boolean).join(', '),
    })
  }
  return out
}

// Where a hotel is, so a day's route can start from it. Looked up once and remembered.
export async function findStay(name: string, address: string | undefined, city: string, signal?: AbortSignal): Promise<Coords | null> {
  const key = `tabi:stay:${name.toLowerCase()}|${city.toLowerCase()}`
  const hit = cached<Coords | 'none'>(key)
  if (hit) return hit === 'none' ? null : hit
  const bias = (await geocodeCity(city, signal).catch(() => null)) ?? undefined
  for (const q of [address ? `${name} ${address}` : '', name].filter(Boolean)) {
    const found = await searchPlaces(q, bias, signal).catch(() => [])
    if (found[0]) {
      const at = { lat: found[0].lat, lon: found[0].lon }
      remember(key, at)
      return at
    }
  }
  remember(key, 'none')
  return null
}

const metres = (a: Coords, b: Coords) => {
  const k = Math.PI / 180
  const x = (b.lon - a.lon) * k * Math.cos(((a.lat + b.lat) / 2) * k)
  return Math.hypot(x, (b.lat - a.lat) * k) * 6371000
}

// The map entry behind a Google Maps pin: the nearest result to its coordinates, or the best name match.
export async function matchPlace(name: string, at?: Coords, signal?: AbortSignal): Promise<Place | null> {
  const found = name ? await searchPlaces(name, at, signal) : []
  if (!at) return found[0] ?? null
  const near = found.map((p) => ({ p, d: metres(at, p) })).sort((a, b) => a.d - b.d)[0]
  if (near && near.d < 400) return near.p
  const url = new URL('https://photon.komoot.io/api/reverse')
  url.searchParams.set('lat', String(at.lat))
  url.searchParams.set('lon', String(at.lon))
  url.searchParams.set('lang', 'en')
  const res = await fetch(url, { signal })
  if (!res.ok) return null
  const data = (await res.json()) as { features: PhotonFeature[] }
  const f = data.features[0]
  if (!f) return null
  const p = f.properties
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  return {
    name: p.name ?? '',
    address: [street, p.district, p.city ?? p.county, p.state].filter(Boolean).join(', '),
    admin: [p.city, p.county, p.state, p.district].filter((x): x is string => Boolean(x)),
    lat: at.lat,
    lon: at.lon,
    category: guessCategory(p.osm_key, p.osm_value, p.name),
  }
}
