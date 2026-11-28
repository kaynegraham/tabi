import { useEffect, useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { downloadCalendar, tripEvents } from '../lib/calendar'
import { eventsHash, isConfigured, lastSync, syncToGoogle, type SyncState } from '../lib/gcal'
import { toast } from '../lib/toast'
import Icon from './Icon'
import Sheet from './Sheet'

export default function CalendarSheet({ onClose }: { onClose: () => void }) {
  const { trip, ideas, stopsFull: stops, flights } = useTrip()
  const events = useMemo(() => tripEvents(trip, ideas, stops, flights), [trip, ideas, stops, flights])
  const [state, setState] = useState<SyncState | null>(() => lastSync(trip.id))
  const [stale, setStale] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    eventsHash(events).then((h) => setStale(Boolean(state) && state!.hash !== h))
  }, [events, state])

  const sync = async () => {
    setBusy('Connecting to Google…')
    setError('')
    try {
      const s = await syncToGoogle(trip, events, (done, total) => setBusy(`Syncing ${done} of ${total}…`))
      setState(s)
      toast(`Synced ${s.count} events to Google Calendar`)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  return (
    <Sheet title="Calendar and reminders" onClose={onClose}>
      <div className="mb-6">
        <h3 className="mb-1 font-semibold">Google Calendar</h3>
        <p className="mb-4 text-sm text-muted">
          Adds a separate calendar called "Tabi: {trip.name}" to your Google account. You get a popup at 8am each day with the plan, 30 minutes before anything with a time, and for flights a day before and three hours before departure, on your phone through the Google Calendar app. Sync again after you change the plan.
        </p>
        {isConfigured ? (
          <>
            <button className="btn btn-primary min-h-13 w-full text-base" disabled={Boolean(busy)} onClick={sync}>
              <Icon name="calendar" /> {busy || (state ? 'Sync again' : 'Sync to Google Calendar')}
            </button>
            {state && (
              <p className="mt-3 text-sm text-muted">
                Last synced {new Date(state.at).toLocaleString()} · {state.count} events
                {stale && <span className="ml-2 font-semibold text-keen">Plan changed since then</span>}
              </p>
            )}
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
            <p className="mt-3 text-xs text-muted">Each person syncs to their own Google account. Tabi can only change the calendar it created.</p>
          </>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Google sync is not set up on this site yet. It needs VITE_GOOGLE_CLIENT_ID (see the README).</p>
        )}
      </div>

      <div className="border-t border-line pt-5">
        <h3 className="mb-1 font-semibold">Apple Calendar and others</h3>
        <p className="mb-3 text-sm text-muted">Download a file once and open it to add everything, reminders included. It does not update by itself.</p>
        <button className="btn w-full" onClick={() => downloadCalendar(trip, ideas, stops, flights)}>
          Download .ics
        </button>
      </div>
    </Sheet>
  )
}
