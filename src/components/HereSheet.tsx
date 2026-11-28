import { useEffect, useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addIdea } from '../lib/db'
import { fmtDay } from '../lib/dates'
import { nextOrder } from '../lib/schedule'
import { matchPlace } from '../lib/places'
import { category as categoryOf } from '../lib/constants'
import { toast } from '../lib/toast'
import Sheet from './Sheet'
import type { Category } from '../types'

interface Spot {
  lat: number
  lon: number
  name: string
  address: string
  city: string
  category: Category
}

const clockIn = (tz: string) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())

// Drops a pin where you are standing: finds the place under you, and saves it to a day or as an idea.
export default function HereSheet({ day, onClose }: { day?: string; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, ideas, days, today, cities, cityOn } = useTrip()
  const [spot, setSpot] = useState<Spot | null>(null)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const inTrip = days.includes(today)
  const [target, setTarget] = useState<string>(day ?? (inTrip ? today : ''))

  useEffect(() => {
    if (!('geolocation' in navigator)) return setError('This browser cannot share your location.')
    const ac = new AbortController()
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const at = { lat: p.coords.latitude, lon: p.coords.longitude }
        let hit = null
        try {
          hit = await matchPlace('', at, ac.signal)
        } catch {
          // offline: the pin is still saved, just without a name
        }
        const city = hit ? (cities.find((c) => hit.admin.some((a) => a.toLowerCase() === c.toLowerCase())) ?? hit.admin[0] ?? '') : ''
        const s: Spot = { ...at, name: hit?.name ?? '', address: hit?.address ?? '', city: city || cityOn(target || today) || cities[0] || '', category: hit && hit.category !== 'other' ? hit.category : 'other' }
        setSpot(s)
        setTitle(s.name || 'Pinned spot')
      },
      (e) => setError(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings, then try again.' : 'Could not get your location. Try again outside or with a better signal.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    )
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = () => {
    if (!spot || !title.trim()) return
    const here = target === today
    addIdea(trip.id, user!, {
      title: title.trim(),
      city: spot.city || cityOn(target) || '',
      category: spot.category,
      priority: 'keen',
      placeName: spot.address,
      lat: spot.lat,
      lon: spot.lon,
      notes: here ? `Dropped here at ${clockIn(trip.timezone)}` : '',
      ...(target ? { scheduledDay: target, order: nextOrder(ideas, target), ...(here ? { scheduledTime: clockIn(trip.timezone) } : {}) } : {}),
    })
    toast(target ? `Added ${title.trim()} to ${fmtDay(target)}` : `Saved ${title.trim()} as an idea`)
    onClose()
  }

  return (
    <Sheet title="Where I am" onClose={onClose}>
      {!spot && !error && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="text-4xl">📍</span>
          <p className="text-muted">Finding where you are…</p>
        </div>
      )}
      {error && (
        <div className="flex flex-col gap-3">
          <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm text-keen">{error}</p>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      )}
      {spot && (
        <div className="flex flex-col gap-4">
          <div>
            <label className="label" htmlFor="heresheet-1">Name</label>
            <input maxLength={LIMITS.title} id="heresheet-1" className="input min-h-13 text-lg font-medium" value={title} onChange={(e) => setTitle(e.target.value)} />
            <p className="mt-2 text-sm text-muted">
              {categoryOf(spot.category).icon} {spot.address || `${spot.lat.toFixed(5)}, ${spot.lon.toFixed(5)}`}
            </p>
          </div>
          <div>
            <span className="label">Add it to</span>
            <div className="scroll-x">
              {inTrip && (
                <button className="chip" data-on={target === today} onClick={() => setTarget(today)}>
                  Today
                </button>
              )}
              {days
                .filter((d) => d !== today)
                .map((d) => (
                  <button key={d} className="chip" data-on={target === d} onClick={() => setTarget(d)}>
                    {fmtDay(d)}
                  </button>
                ))}
              <button className="chip" data-on={target === ''} onClick={() => setTarget('')}>
                Just an idea
              </button>
            </div>
          </div>
          <button className="btn btn-primary min-h-13 text-base" disabled={!title.trim()} onClick={save}>
            {target ? `Add to ${target === today ? 'today' : fmtDay(target)}` : 'Save as an idea'}
          </button>
        </div>
      )}
    </Sheet>
  )
}
