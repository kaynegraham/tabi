import { useTrip } from '../trip'
import { arrAt, clock, depAt } from '../lib/flights'
import { diffDays, fmtDay, fmtLong, fmtRange } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { category, priority } from '../lib/constants'
import { kindOf } from '../lib/transport'
import { weatherIcon } from '../lib/weather'
import Icon from '../components/Icon'

// A plain, printable version of the plan: flights, where you are staying, bookings and a rough day by day.
// "Print or save as PDF" uses the browser's own print dialog, and the page lays itself out for paper.
export default function Itinerary() {
  const { trip, days, flights, stopsFull, trains, ideas, members, weatherOn, cityOn } = useTrip()
  const stays = stopsFull.filter((s) => s.accommodation)
  const names = members.map((m) => m.name).filter((n) => n && n !== 'Someone')

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-5 flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-surface p-4">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Itinerary</div>
          <p className="text-sm text-muted">The basics on paper: flights, stays and a day by day. Choose “Save as PDF” in the print window.</p>
        </div>
        <button className="btn btn-primary" onClick={() => window.print()}>
          <Icon name="download" className="h-4 w-4" /> Print or save PDF
        </button>
      </div>

      <article className="print-sheet rounded-3xl bg-white p-8 text-[13px] leading-relaxed text-neutral-900 shadow-2xl">
        <header className="border-b-2 border-neutral-900 pb-4">
          <h1 className="text-3xl font-bold tracking-tight">{trip.name}</h1>
          <p className="mt-1 text-neutral-600">
            {fmtRange(trip.startDate, trip.endDate)} · {days.length} days
            {names.length > 0 && ` · ${names.join(', ')}`}
          </p>
        </header>

        {flights.length > 0 && (
          <Section title="Flights">
            {flights.map((f) => (
              <div key={f.id} className="flex gap-4 border-b border-neutral-200 py-2 last:border-0">
                <div className="w-24 shrink-0 font-semibold">{fmtDay(f.date)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {f.number} {f.airline && `· ${f.airline}`}
                  </div>
                  <div>
                    {f.fromCity ?? f.fromIata} ({f.fromIata}) {clock(depAt(f))} → {f.toCity ?? f.toIata} ({f.toIata}) {clock(arrAt(f))}
                    {arrAt(f) && f.depLocal && arrAt(f)!.slice(0, 10) !== f.date && ` (arrives ${fmtDay(arrAt(f)!.slice(0, 10))})`}
                  </div>
                  <div className="text-neutral-600">
                    {[f.depTerminal && `Departs terminal ${f.depTerminal}`, f.depGate && `gate ${f.depGate}`, f.arrTerminal && `Arrives terminal ${f.arrTerminal}`, f.bookingRef && `Booking ${f.bookingRef}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
            ))}
          </Section>
        )}

        {stays.length > 0 && (
          <Section title="Where you are staying">
            {stays.map((s) => (
              <div key={s.id} className="flex gap-4 border-b border-neutral-200 py-2 last:border-0">
                <div className="w-24 shrink-0 font-semibold">{s.city}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{s.accommodation}</div>
                  <div>
                    {fmtRange(s.startDate, s.endDate)} · {diffDays(s.startDate, s.endDate)} {diffDays(s.startDate, s.endDate) === 1 ? 'night' : 'nights'}
                  </div>
                  <div className="text-neutral-600">{[s.checkIn && `Check in from ${s.checkIn}`, s.checkOut && `check out by ${s.checkOut}`].filter(Boolean).join(' · ')}</div>
                  <div className="text-neutral-600">{[s.address, s.bookingRef && `Booking ${s.bookingRef}`].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
            ))}
          </Section>
        )}

        {trains.length > 0 && (
          <Section title="Trains, buses and bookings">
            {trains.map((t) => (
              <div key={t.id} className="flex gap-4 border-b border-neutral-200 py-2 last:border-0">
                <div className="w-24 shrink-0 font-semibold">{fmtDay(t.date)}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {kindOf(t).icon} {t.from} → {t.to}
                  </div>
                  <div>{[t.time && `${t.time}${t.arrive ? ` to ${t.arrive}` : ''}`, t.line, t.platform && `platform ${t.platform}`, t.seats && `seats ${t.seats}`].filter(Boolean).join(' · ')}</div>
                  <div className="text-neutral-600">{[t.ref && `Booking ${t.ref}`, t.notes].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
            ))}
          </Section>
        )}

        <Section title="Day by day">
          {days.map((d) => {
            const items = itemsOn(ideas, d)
            const w = weatherOn(d)
            const note = trip.dayNotes?.[d]
            return (
              <div key={d} className="break-inside-avoid border-b border-neutral-200 py-3 last:border-0">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h3 className="text-base font-bold">
                    Day {diffDays(trip.startDate, d) + 1} · {fmtLong(d)}
                  </h3>
                  <span className="font-semibold text-neutral-700">{cityOn(d)}</span>
                  {w && (
                    <span className="text-neutral-500">
                      {weatherIcon(w.code)} {w.hi}° / {w.lo}°{w.typical ? ' typical' : ''}
                    </span>
                  )}
                </div>
                {note && <p className="mt-1 whitespace-pre-wrap text-neutral-700">{note}</p>}
                {items.length === 0 ? (
                  <p className="mt-1 text-neutral-400">Nothing planned yet</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {items.map((i) => (
                      <li key={i.id} className="flex gap-3">
                        <span className="w-12 shrink-0 text-neutral-500">{i.scheduledTime ?? ''}</span>
                        <span className="min-w-0 flex-1">
                          <b>{i.title}</b>
                          <span className="text-neutral-500">
                            {' '}
                            · {category(i.category).label}
                            {i.priority === 'must' && ` · ${priority(i.priority).label}`}
                          </span>
                          {i.placeName && <span className="block text-neutral-500">{i.placeName}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </Section>

        <footer className="mt-6 border-t border-neutral-300 pt-3 text-[11px] text-neutral-500">Made with Tabi · plans change, so check times before you go.</footer>
      </article>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-1 border-b border-neutral-300 pb-1 text-xs font-bold tracking-[0.14em] text-neutral-500 uppercase">{title}</h2>
      {children}
    </section>
  )
}
