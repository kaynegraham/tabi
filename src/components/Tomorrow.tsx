import { useTrip } from '../trip'
import { addDays, fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { category } from '../lib/constants'
import StayLink from './StayLink'
import WeatherChip from './WeatherChip'
import FlightRow, { flightsOn } from './FlightRow'
import { TransferRow } from './Transfers'

// The evening-before view: what is on, what to pack, and whether bags need to move.
export default function Tomorrow() {
  const { today, days, ideas, cityOn, staysOn, weatherOn, flights, transfers } = useTrip()
  const next = addDays(today, 1)
  if (!days.includes(next)) return null

  const plan = itemsOn(ideas, next)
  const moves = transfers.filter((t) => t.date === next)
  const fly = flightsOn(flights, next)
  const w = weatherOn(next)
  const here = cityOn(today)
  const there = cityOn(next)
  const moving = Boolean(here && there && here !== there) || fly.length > 0
  const stay = staysOn(next).find((s) => s.accommodation)
  const notes = [
    moving && 'Moving on tomorrow: pack tonight. Luggage forwarding (takkyubin) from the hotel usually needs sending by the afternoon before.',
    w?.wet && !w.typical && 'Rain likely. Pack an umbrella and keep an indoor backup.',
    w && w.lo <= 8 && 'Cold start. Layer up.',
    plan.length === 0 && !moving && 'Nothing planned yet. Pick something from the ideas pool tonight.',
  ].filter(Boolean) as string[]

  return (
    <section className="card p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Tomorrow</div>
          <h2 className="display text-2xl font-semibold">{fmtDay(next)}</h2>
        </div>
        <div className="text-right text-sm">
          {there && <div className="font-semibold">{there}</div>}
          <WeatherChip w={w} className="justify-end text-muted" />
        </div>
      </div>

      {(moves.length > 0 || fly.length > 0) && (
        <div className="mb-3 flex flex-col gap-2">
          {moves.map((t) => (
            <TransferRow key={t.id} t={t} />
          ))}
          {fly.map(({ flight, leg }) => (
            <FlightRow key={flight.id + leg} flight={flight} leg={leg} />
          ))}
        </div>
      )}

      {plan.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1.5">
          {plan.map((i) => (
            <li key={i.id} className="flex items-center gap-2.5 text-sm">
              <span>{category(i.category).icon}</span>
              <span className="min-w-0 flex-1 truncate">{i.title}</span>
              {i.scheduledTime && <span className="text-muted">{i.scheduledTime}</span>}
            </li>
          ))}
        </ul>
      )}

      {stay && (
        <div className="mb-3 flex text-sm text-muted">
          <StayLink name={stay.accommodation!} icon="h-4 w-4" />
        </div>
      )}
      {notes.map((n) => (
        <p key={n} className="mt-2 rounded-2xl bg-surface2 px-3.5 py-2.5 text-sm">
          {n}
        </p>
      ))}
    </section>
  )
}
