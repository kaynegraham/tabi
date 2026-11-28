import { useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { epochIn, untilText } from '../lib/transport'
import { saveLastTrain } from '../lib/db'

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
      <button className="guest-hide btn btn-sm self-start" onClick={ask}>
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
