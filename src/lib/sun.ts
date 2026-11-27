import { geocodeCity } from './geo'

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
