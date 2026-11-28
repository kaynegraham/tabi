import { arrAt, clock, depAt } from '../lib/flights'
import { StatusChip } from './FlightCard'
import type { Flight } from '../types'

export const flightsOn = (flights: Flight[], day: string) =>
  flights.flatMap((f): { flight: Flight; leg: 'dep' | 'arr' }[] => {
    const dep = (depAt(f) ?? f.date).slice(0, 10)
    const arr = arrAt(f)?.slice(0, 10)
    if (dep === day) return [{ flight: f, leg: 'dep' }]
    if (arr === day) return [{ flight: f, leg: 'arr' }]
    return []
  })

// Compact flight line for a day card.
export default function FlightRow({ flight: f, leg }: { flight: Flight; leg: 'dep' | 'arr' }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/5 px-3 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-lg">✈️</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          {f.number} {f.fromIata} → {f.toIata}
        </span>
        <span className="block text-xs text-muted">
          {leg === 'dep'
            ? `Departs ${clock(depAt(f)) || 'time not set'}${f.depTerminal ? ` · T${f.depTerminal}` : ''}${f.depGate ? ` · gate ${f.depGate}` : ''}`
            : `Arrives ${clock(arrAt(f))}${f.arrTerminal ? ` · T${f.arrTerminal}` : ''}`}
        </span>
        <span className="mt-1.5 block empty:hidden">
          <StatusChip flight={f} />
        </span>
      </span>
    </div>
  )
}
