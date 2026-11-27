import { useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { geocodeCity } from '../lib/geo'
import { quakeDistance, recentQuakes, SHINDO, type Quake } from '../lib/japan'
import { epochIn, untilText } from '../lib/transport'
import { saveLastTrain } from '../lib/db'
import { Link } from 'react-router-dom'

// A strong quake close by in the last few hours, or any tsunami warning. Stays quiet otherwise.
export function QuakeAlert({ city }: { city: string }) {
  const [hit, setHit] = useState<{ q: Quake; km: number } | null>(null)
  useEffect(() => {
    if (!city || !navigator.onLine) return
    const ac = new AbortController()
    ;(async () => {
      try {
        const at = await geocodeCity(city, ac.signal)
        if (!at) return
        const quakes = await recentQuakes(ac.signal)
        const found = quakes
          .map((q) => ({ q, km: quakeDistance(q, at), age: Date.now() - epochIn('Asia/Tokyo', q.time.slice(0, 10), q.time.slice(11, 16)) }))
          .find((x) => x.age < 6 * 3600_000 && x.km < 400 && (x.q.scale >= 40 || x.q.tsunami))
        if (found) setHit({ q: found.q, km: found.km })
      } catch {
        // offline or the feed is down: no banner
      }
    })()
    return () => ac.abort()
  }, [city])
  if (!hit) return null
  return (
    <Link to="japan" className="card flex items-center gap-3 border-red-500/60 bg-red-500/10 p-4">
      <span className="text-3xl">🚨</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          Earthquake near {city}: shindo {SHINDO[hit.q.scale]}, M{hit.q.magnitude.toFixed(1)}
        </span>
        <span className="block text-sm text-muted">
          {hit.q.place}, {Math.round(hit.km)} km away{hit.q.tsunami ? '. Tsunami warning, move to high ground.' : '. Tap for what to do.'}
        </span>
      </span>
    </Link>
  )
}

export function LastTrain({ city, hotel }: { city: string; hotel?: string }) {
  const { trip, today } = useTrip()
  const set = trip.lastTrain
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60000)
    return () => clearInterval(t)
  }, [])
  const ask = () => {
    const v = prompt('Last train home (24-hour, like 23:42). Leave empty to remove.', set ?? '')
    if (v === null) return
    const t = v.trim()
    if (t && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(t)) return
    saveLastTrain(trip.id, t ? t.padStart(5, '0') : '')
  }
  if (!set) {
    return (
      <button className="btn btn-sm self-start" onClick={ask}>
        🚃 Set the last train home
      </button>
    )
  }
  // after midnight but before the early morning still counts toward the evening before
  const left = epochIn(trip.timezone, today, set) - Date.now()
  const dest = encodeURIComponent([hotel, city].filter(Boolean).join(', '))
  return (
    <section className="card flex items-center gap-3 p-4">
      <span className="text-3xl">🚃</span>
      <span className="min-w-0 flex-1">
        <button className="block text-left font-semibold" onClick={ask}>
          Last train {set}
        </button>
        <span className={`block text-sm ${left > 0 && left < 90 * 60_000 ? 'font-semibold text-accent' : 'text-muted'}`}>{left > 0 ? `In ${untilText(left)}` : 'Gone for tonight, taxi time'}</span>
      </span>
      {dest && (
        <a className="btn btn-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=transit`} target="_blank" rel="noreferrer">
          Route home
        </a>
      )}
    </section>
  )
}
