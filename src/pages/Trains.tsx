import { useState } from 'react'
import { useTrip } from '../trip'
import { fmtDay } from '../lib/dates'
import { toast } from '../lib/toast'
import { directionsUrl, downloadIcs, epochIn, untilText } from '../lib/transport'
import TrainSheet, { TrainRow } from '../components/TrainSheet'
import Icon from '../components/Icon'
import type { Train } from '../types'

export default function Trains() {
  const { trip, trains, transfers } = useTrip()
  const now = Date.now()
  const next = trains.find((t) => t.time && epochIn(trip.timezone, t.date, t.time) > now)
  const [editing, setEditing] = useState<Train | 'new' | null>(null)
  const dates = [...new Set(trains.map((t) => t.date))]

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <button className="guest-hide btn btn-primary min-h-12" onClick={() => setEditing('new')}>
        <Icon name="plus" className="h-5 w-5" /> Add a train, bus or booking
      </button>

      {next && (
        <div className="card border-accent/40 p-4">
          <div className="text-[10px] font-bold tracking-[0.14em] text-accent">NEXT UP · IN {untilText(epochIn(trip.timezone, next.date, next.time) - now).toUpperCase()}</div>
          <TrainRow train={next} onOpen={() => setEditing(next)} />
        </div>
      )}

      {trains.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <span className="text-5xl">🚆</span>
          <h2 className="display text-2xl font-semibold">Trains, buses and bookings</h2>
          <p className="max-w-sm text-muted">Add each train or bus with its time, line and seats. It shows on that day in Days, and you can tap it anywhere to edit.</p>
          {transfers.length > 0 && <p className="text-xs text-muted">Your route already has {transfers.length} city to city transfers. Add the actual trains here.</p>}
        </div>
      )}

      {dates.map((d) => (
        <section key={d}>
          <h2 className="display mb-2 px-1 text-lg font-semibold">{fmtDay(d)}</h2>
          <div className="flex flex-col gap-2">
            {trains
              .filter((t) => t.date === d)
              .map((t) => (
                <div key={t.id}>
                  <TrainRow train={t} onOpen={() => setEditing(t)} />
                  {t.notes && <p className="mt-1 px-3 text-xs text-muted">{t.notes}</p>}
                  <div className="mt-1.5 flex flex-wrap gap-2 px-1">
                    {t.ref && (
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(t.ref!).then(() => toast(`Copied ${t.ref}`), () => {})
                        }}
                      >
                        Copy ref {t.ref}
                      </button>
                    )}
                    <a className="btn btn-sm" href={directionsUrl(t)} target="_blank" rel="noreferrer">
                      Directions
                    </a>
                    {t.time && (
                      <button className="btn btn-sm" onClick={() => downloadIcs(t, trip.timezone)}>
                        Add to calendar
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </section>
      ))}

      {editing && <TrainSheet existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
