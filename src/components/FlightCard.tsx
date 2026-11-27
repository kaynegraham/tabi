import { useState } from 'react'
import { useTrip } from '../trip'
import { saveFlight } from '../lib/db'
import { arrAt, clock, delayMinutes, depAt, durationMinutes, fmtDuration, lookupFlight, statusInfo } from '../lib/flights'
import { fmtDay } from '../lib/dates'
import { toast } from '../lib/toast'
import FlightSheet from './FlightSheet'
import Icon from './Icon'
import type { Flight } from '../types'

const tone = { ok: 'bg-ok/15 text-ok', warn: 'bg-keen/15 text-keen', bad: 'bg-accent/15 text-accent', muted: 'bg-surface2 text-muted' }

export function StatusChip({ flight }: { flight: Flight }) {
  const s = statusInfo(flight)
  if (!s) return null
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone[s.tone]}`}>{s.label}</span>
}

const ago = (t?: number) => {
  if (!t) return ''
  const m = Math.round((Date.now() - t) / 6e4)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}

export default function FlightCard({ flight: f }: { flight: Flight }) {
  const { trip } = useTrip()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const dep = depAt(f)
  const arr = arrAt(f)
  const mins = durationMinutes(f)
  const late = delayMinutes(f)
  const nextDay = dep && arr && arr.slice(0, 10) > dep.slice(0, 10)

  const refresh = async () => {
    setBusy(true)
    const r = await lookupFlight(f.number, f.date)
    if ('flight' in r) {
      const { number: _n, date: _d, ...fresh } = r.flight
      saveFlight(trip.id, f.id, { ...(fresh as object), depRevised: fresh.depRevised ?? '', arrRevised: fresh.arrRevised ?? '', number: f.number, date: f.date, checkedAt: Date.now() } as Omit<Flight, 'id'>)
      toast('Flight status updated')
    } else toast(r.error === 'not-configured' ? 'Live status is not switched on yet' : r.error === 'quota' ? 'Monthly lookup allowance used up' : r.error === 'not-found' ? 'No live data for that flight yet' : 'Could not reach the flight service', 'error')
    setBusy(false)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(f.bookingRef!)
      toast('Booking ref copied')
    } catch {
      toast('Could not copy', 'error')
    }
  }

  return (
    <div className="card overflow-hidden">
      <button className="block w-full p-5 text-left transition active:opacity-80" onClick={() => setEditing(true)}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-surface3 px-2.5 py-1 font-mono text-sm font-bold">{f.number}</span>
          {f.airline && <span className="text-sm text-muted">{f.airline}</span>}
          <span className="ml-auto" />
          <StatusChip flight={f} />
        </div>

        <div className="flex items-center gap-3">
          <div className="min-w-0">
            <div className="display text-3xl font-semibold">{f.fromIata || '···'}</div>
            <div className="truncate text-sm text-muted">{f.fromCity}</div>
          </div>
          <div className="flex flex-1 flex-col items-center gap-1 text-muted">
            <span className="text-xs">{mins ? fmtDuration(mins) : ''}</span>
            <div className="relative h-px w-full bg-line">
              <Icon name="arrow" className="absolute -top-2.5 right-0 h-5 w-5" />
            </div>
          </div>
          <div className="min-w-0 text-right">
            <div className="display text-3xl font-semibold">{f.toIata || '···'}</div>
            <div className="truncate text-sm text-muted">{f.toCity}</div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs text-muted">{fmtDay(dep?.slice(0, 10) ?? f.date)}</div>
            <div className="text-lg font-semibold">
              {clock(dep) || 'Time not set'}
              {late >= 15 && <span className="ml-2 text-xs font-semibold text-keen line-through opacity-70">{clock(f.depLocal)}</span>}
            </div>
            {(f.depTerminal || f.depGate) && <div className="text-xs text-muted">{[f.depTerminal && `Terminal ${f.depTerminal}`, f.depGate && `Gate ${f.depGate}`].filter(Boolean).join(' · ')}</div>}
          </div>
          <div className="text-right">
            <div className="text-xs text-muted">{arr ? fmtDay(arr.slice(0, 10)) : ''}</div>
            <div className="text-lg font-semibold">
              {clock(arr) || ''}
              {nextDay && <span className="ml-1 align-top text-xs text-muted">+1</span>}
            </div>
            {(f.arrTerminal || f.arrBaggage) && <div className="text-xs text-muted">{[f.arrTerminal && `Terminal ${f.arrTerminal}`, f.arrBaggage && `Belt ${f.arrBaggage}`].filter(Boolean).join(' · ')}</div>}
          </div>
        </div>
        {f.notes && <p className="mt-3 text-sm text-muted">{f.notes}</p>}
      </button>

      <div className="flex items-center gap-2 border-t border-line px-5 py-3">
        {f.bookingRef ? (
          <button className="btn btn-sm font-mono" onClick={copy} aria-label="Copy booking reference">
            <Icon name="copy" className="h-4 w-4" /> {f.bookingRef}
          </button>
        ) : (
          <span className="text-xs text-muted">No booking ref</span>
        )}
        <span className="ml-auto text-xs text-muted">{f.checkedAt ? `Updated ${ago(f.checkedAt)}` : 'Not checked yet'}</span>
        <button className="btn btn-icon btn-sm" disabled={busy} onClick={refresh} aria-label="Refresh status">
          <Icon name="undo" className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {editing && <FlightSheet flight={f} onClose={() => setEditing(false)} />}
    </div>
  )
}
