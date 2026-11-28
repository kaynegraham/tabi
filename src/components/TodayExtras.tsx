import { useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { epochIn, untilText } from '../lib/transport'
import { saveLastTrain } from '../lib/db'
import { parseTime } from '../lib/validate'
import AskSheet from './AskSheet'

export function LastTrain({ city, hotel }: { city: string; hotel?: string }) {
  const { trip, today } = useTrip()
  const set = trip.lastTrain
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60000)
    return () => clearInterval(t)
  }, [])
  const [asking, setAsking] = useState(false)
  const ask = () => setAsking(true)
  const sheet = asking && (
    <AskSheet
      title="Last train home"
      label="Leaves at"
      initial={set ?? ''}
      placeholder="23:42"
      hint="Like 23:42 or 11:42pm."
      clearable="Remove it"
      read={(t) => {
        const time = parseTime(t)
        return time ? { value: time } : { error: 'That does not look like a time. Try 23:42 or 11:42pm.' }
      }}
      onSave={(t) => saveLastTrain(trip.id, t ?? '')}
      onClose={() => setAsking(false)}
    />
  )
  if (!set) {
    return (
      <>
        <button className="btn btn-sm self-start" onClick={ask}>
          🚃 Set the last train home
        </button>
        {sheet}
      </>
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
      {sheet}
    </section>
  )
}
