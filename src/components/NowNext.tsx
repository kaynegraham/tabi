import { useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { itemsOn } from '../lib/schedule'
import { editIdea } from '../lib/db'
import { category } from '../lib/constants'
import { distanceKm, fmtDistance, type Coords } from '../lib/geo'
import { zonedToUtc } from '../lib/flights'
import Icon from './Icon'

const WALK_KMH = 4.8

const clock = (ms: number, tz: string) => new Date(ms).toLocaleTimeString('en-AU', { timeZone: tz, hour: 'numeric', minute: '2-digit' })

// What is next today, how far away it is and when to leave, updated as the clock and your position move.
export default function NowNext() {
  const { trip, ideas, today } = useTrip()
  const [now, setNow] = useState(Date.now())
  const [here, setHere] = useState<Coords | null>(null)
  const [asked, setAsked] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!asked || !navigator.geolocation) return
    const id = navigator.geolocation.watchPosition((p) => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), () => setAsked(false), { enableHighAccuracy: true, maximumAge: 20_000, timeout: 15_000 })
    return () => navigator.geolocation.clearWatch(id)
  }, [asked])

  const plan = itemsOn(ideas, today)
  const at = (i: (typeof plan)[number]) => (i.scheduledTime ? zonedToUtc(`${today}T${i.scheduledTime}`, trip.timezone) : null)
  // the first thing not done, skipping timed things that started more than half an hour ago
  const next = plan.find((i) => !i.done && (at(i) === null || at(i)! > now - 30 * 60_000))
  if (!next) return null

  const start = at(next)
  const mins = start ? Math.round((start - now) / 60_000) : null
  const km = here && next.lat !== undefined && next.lon !== undefined ? distanceKm(here, { lat: next.lat, lon: next.lon }) : null
  const walk = km !== null ? Math.round((km / WALK_KMH) * 60) : null
  const useTrain = km !== null && km > 2.5
  const leaveBy = start && walk !== null ? start - (useTrain ? walk * 0.5 + 15 : walk + 5) * 60_000 : null
  const late = leaveBy !== null && leaveBy < now

  const dest = next.lat !== undefined ? `${next.lat},${next.lon}` : encodeURIComponent(`${next.placeName || next.title} ${next.city}`)
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=${useTrain ? 'transit' : 'walking'}`

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-2xl">{category(next.category).icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Up next{start ? ` · ${clock(start, trip.timezone)}` : ''}</div>
          <div className="truncate text-lg font-semibold">{next.title}</div>
          <div className="truncate text-sm text-muted">
            {[next.placeName, mins !== null ? (mins > 0 ? `in ${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`}` : 'now') : null].filter(Boolean).join(' · ')}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface2 px-4 py-3 text-sm">
        {km !== null ? (
          <>
            <span className="font-medium">{fmtDistance(km)} away</span>
            <span className="text-muted">
              · {useTrain ? `about ${Math.round(walk! * 0.5 + 15)} min by train` : `${walk} min walk`}
            </span>
            {leaveBy !== null && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${late ? 'bg-red-500/20 text-red-400' : 'bg-accent/15 text-accent'}`}>
                {late ? 'Leave now' : `Leave by ${clock(leaveBy, trip.timezone)}`}
              </span>
            )}
          </>
        ) : (
          <button className="text-muted underline" onClick={() => setAsked(true)}>
            {asked ? 'Finding you…' : 'Use my location for distance and leave time'}
          </button>
        )}
        <span className="flex-1" />
        <a className="btn btn-sm" href={dir} target="_blank" rel="noreferrer">
          <Icon name="route" className="h-4 w-4" /> Directions
        </a>
        <button className="btn btn-sm" onClick={() => editIdea(trip.id, next.id, { done: true })}>
          <Icon name="check" className="h-4 w-4" /> Done
        </button>
      </div>
    </section>
  )
}
