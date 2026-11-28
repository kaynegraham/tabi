const read = <T>(key: string): T | null => {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : null
  } catch {
    return null
  }
}

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable or full
  }
}

export const cached = read
export const remember = write

export interface Coords {
  lat: number
  lon: number
}

export async function geocodeCity(city: string, signal?: AbortSignal): Promise<Coords | null> {
  const key = `tabi:geo:${city.toLowerCase()}`
  const hit = read<Coords | 'none'>(key)
  if (hit) return hit === 'none' ? null : hit
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en`
  const res = await fetch(url, { signal })
  if (!res.ok) return null
  const data = (await res.json()) as { results?: { latitude: number; longitude: number }[] }
  const r = data.results?.[0]
  if (!r) {
    write(key, 'none')
    return null
  }
  const coords = { lat: r.latitude, lon: r.longitude }
  write(key, coords)
  return coords
}

export function distanceKm(a: Coords, b: Coords) {
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export const fmtDistance = (km: number) => (km < 1 ? `${Math.round(km * 10) * 100} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`)
