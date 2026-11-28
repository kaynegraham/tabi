import { addDays, diffDays, eachDay } from './dates'
import { cached, geocodeCity, remember } from './geo'

export interface Weather {
  code: number
  hi: number
  lo: number
  wet: boolean
  typical: boolean
}

export const weatherIcon = (code: number) => {
  if (code === 0) return '☀️'
  if (code <= 2) return '🌤️'
  if (code === 3) return '☁️'
  if (code <= 48) return '🌫️'
  if (code <= 57) return '🌦️'
  if (code <= 67) return '🌧️'
  if (code <= 77) return '❄️'
  if (code <= 82) return '🌧️'
  if (code <= 86) return '❄️'
  return '⛈️'
}

interface Daily {
  time: string[]
  weather_code: number[]
  temperature_2m_max: number[]
  temperature_2m_min: number[]
  precipitation_probability_max?: number[]
  precipitation_sum?: number[]
}

async function get(url: string): Promise<Daily | null> {
  const res = await fetch(url).catch(() => null)
  if (!res?.ok) return null
  return ((await res.json()) as { daily?: Daily }).daily ?? null
}

// Real forecast for the next 16 days; for later dates, what the weather was on the same dates last year.
export async function weatherForRange(city: string, start: string, end: string, today: string): Promise<Record<string, Weather>> {
  // a forecast moves, so what is kept is only good for a few hours
  const key = `tabi:wx:${city.toLowerCase()}:${start}:${end}:${today}:${Math.floor(Date.now() / (3 * 3600_000))}`
  const hit = cached<Record<string, Weather>>(key)
  if (hit) return hit

  const coords = await geocodeCity(city)
  if (!coords) return {}
  const out: Record<string, Weather> = {}
  const base = `latitude=${coords.lat}&longitude=${coords.lon}&timezone=auto`

  const fStart = start < today ? today : start
  const fEnd = diffDays(today, end) > 15 ? addDays(today, 15) : end
  let forecastMissed = false
  if (fStart <= fEnd) {
    const d = await get(
      `https://api.open-meteo.com/v1/forecast?${base}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&start_date=${fStart}&end_date=${fEnd}`,
    )
    if (!d) forecastMissed = true
    d?.time.forEach((t, i) => {
      out[t] = {
        code: d.weather_code[i],
        hi: Math.round(d.temperature_2m_max[i]),
        lo: Math.round(d.temperature_2m_min[i]),
        wet: (d.precipitation_probability_max?.[i] ?? 0) >= 60,
        typical: false,
      }
    })
  }

  const lacking = eachDay(start, end).filter((d) => !out[d])
  if (lacking.length) {
    const shift = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`
    const d = await get(
      `https://archive-api.open-meteo.com/v1/archive?${base}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&start_date=${shift(lacking[0], -1)}&end_date=${shift(lacking[lacking.length - 1], -1)}`,
    )
    d?.time.forEach((t, i) => {
      const day = shift(t, 1)
      if (out[day] || !lacking.includes(day)) return
      out[day] = {
        code: d.weather_code[i],
        hi: Math.round(d.temperature_2m_max[i]),
        lo: Math.round(d.temperature_2m_min[i]),
        wet: (d.precipitation_sum?.[i] ?? 0) >= 5,
        typical: true,
      }
    })
  }

  // when the forecast could not be had, the last-year stand-ins are shown but not kept, so the next look asks again
  if (Object.keys(out).length && !forecastMissed) remember(key, out)
  return out
}
