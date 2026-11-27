import { geocodeCity, distanceKm, type Coords } from './geo'

export interface Quake {
  id: string
  time: string
  place: string
  magnitude: number
  depth: number
  scale: number
  tsunami: boolean
  lat: number
  lon: number
}

// JMA seismic intensity (shindo) as the feed codes it.
export const SHINDO: Record<number, string> = { 10: '1', 20: '2', 30: '3', 40: '4', 45: '5-', 50: '5+', 55: '6-', 60: '6+', 70: '7' }

export async function recentQuakes(signal?: AbortSignal): Promise<Quake[]> {
  const res = await fetch('https://api.p2pquake.net/v2/history?codes=551&limit=40', { signal })
  if (!res.ok) throw new Error('quake feed unavailable')
  const rows = (await res.json()) as {
    id: string
    earthquake: { time: string; maxScale?: number; domesticTsunami?: string; hypocenter: { name?: string; latitude: number; longitude: number; magnitude: number; depth: number } }
  }[]
  const seen = new Set<string>()
  return rows
    .filter((r) => r.earthquake?.hypocenter && r.earthquake.hypocenter.latitude > -90 && (r.earthquake.maxScale ?? 0) > 0)
    .filter((r) => {
      const k = `${r.earthquake.time}${r.earthquake.hypocenter.name}`
      return !seen.has(k) && seen.add(k)
    })
    .map((r) => ({
      id: r.id,
      time: r.earthquake.time.replace(/\//g, '-').slice(0, 16),
      place: r.earthquake.hypocenter.name || 'Unnamed area',
      magnitude: r.earthquake.hypocenter.magnitude,
      depth: r.earthquake.hypocenter.depth,
      scale: r.earthquake.maxScale ?? 0,
      tsunami: !['None', 'Unknown', undefined, ''].includes(r.earthquake.domesticTsunami),
      lat: r.earthquake.hypocenter.latitude,
      lon: r.earthquake.hypocenter.longitude,
    }))
}

export const quakeDistance = (q: Quake, at: Coords) => distanceKm(at, { lat: q.lat, lon: q.lon })

export interface Sun {
  sunrise: string
  sunset: string
  goldenStart: string
  blueEnd: string
}

const hm = (iso: string) => iso.slice(11, 16)
const shift = (iso: string, min: number) => {
  const [h, m] = hm(iso).split(':').map(Number)
  const t = (((h * 60 + m + min) % 1440) + 1440) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export async function sunTimes(city: string, date: string, signal?: AbortSignal): Promise<Sun | null> {
  const at = await geocodeCity(city, signal)
  if (!at) return null
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&daily=sunrise,sunset&timezone=auto&start_date=${date}&end_date=${date}`
  const res = await fetch(url, { signal })
  if (!res.ok) return null
  const d = ((await res.json()) as { daily?: { sunrise: string[]; sunset: string[] } }).daily
  if (!d?.sunrise?.[0]) return null
  return { sunrise: hm(d.sunrise[0]), sunset: hm(d.sunset[0]), goldenStart: shift(d.sunset[0], -60), blueEnd: shift(d.sunset[0], 35) }
}

// Tax-free shopping in Japan: spend of ¥5,000 or more (before tax) in one shop, goods sealed, passport on you.
export const TAX_FREE_MIN = 5000
export const taxFreeRefund = (priceWithTax: number) => Math.round(priceWithTax - priceWithTax / 1.1)
export const preTax = (priceWithTax: number) => priceWithTax / 1.1
