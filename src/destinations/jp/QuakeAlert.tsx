import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { geocodeCity } from '../../lib/geo'
import { epochIn } from '../../lib/transport'
import { quakeDistance, recentQuakes, SHINDO, type Quake } from './japan'

// A strong quake close by in the last few hours, or any tsunami warning. Stays quiet otherwise.
export default function QuakeAlert({ city }: { city: string }) {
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
    <Link to="info" className="card flex items-center gap-3 border-red-500/60 bg-red-500/10 p-4">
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
