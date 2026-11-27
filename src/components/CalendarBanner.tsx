import { useEffect, useMemo, useRef, useState } from 'react'
import { useTrip } from '../trip'
import { tripEvents } from '../lib/calendar'
import { eventsHash, hasValidToken, isConfigured, lastSync, syncToGoogle } from '../lib/gcal'
import { toast } from '../lib/toast'
import Icon from './Icon'

// Keeps Google Calendar in step with the plan while the app is open. After the first manual sync, any change
// is pushed a few seconds later as long as Google's one-hour access is still valid. When it has lapsed, a
// bar asks for one tap (Google needs a person to approve, so it cannot be done silently).
export default function CalendarBanner() {
  const { trip, ideas, stopsFull, flights } = useTrip()
  const events = useMemo(() => tripEvents(trip, ideas, stopsFull, flights), [trip, ideas, stopsFull, flights])
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const sync = async (auto: boolean) => {
    setBusy(true)
    setError('')
    try {
      await syncToGoogle(trip, events)
      setStale(false)
      toast(auto ? 'Google Calendar updated' : 'Google Calendar synced')
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  useEffect(() => {
    if (!isConfigured || !lastSync(trip.id) || !navigator.onLine) return
    let alive = true
    eventsHash(events).then((h) => {
      if (!alive) return
      const prior = lastSync(trip.id)
      if (!prior || prior.hash === h) return setStale(false)
      setStale(true)
      if (hasValidToken()) timer.current = setTimeout(() => sync(true), 3000)
    })
    return () => {
      alive = false
      clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events])

  if (!stale && !busy && !error) return null
  return (
    <div className="flex items-center gap-3 border-b border-line bg-surface2 px-4 py-2 text-sm">
      <Icon name="calendar" className="h-4 w-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">{error ? error : busy ? 'Updating Google Calendar…' : 'Google Calendar is out of date'}</span>
      {!busy && (
        <button className="btn btn-sm shrink-0" onClick={() => sync(false)}>
          {error ? 'Try again' : 'Sync now'}
        </button>
      )}
    </div>
  )
}
