import { useState, type FormEvent } from 'react'
import { useTrip } from '../trip'
import { diffDays, fmtRange } from '../lib/dates'
import { newStopRef, removeStop, saveStop } from '../lib/db'
import { toast } from '../lib/toast'
import Sheet from '../components/Sheet'
import DateField from '../components/DateField'
import Icon from '../components/Icon'
import Discover from '../components/Discover'
import FlightCard from '../components/FlightCard'
import FlightSheet from '../components/FlightSheet'
import Transfers from '../components/Transfers'
import PlaceCard, { usePlaceCardLabel } from '../components/PlaceCard'
import { findStay } from '../lib/places'
import { useCityImage } from '../lib/useCityImage'
import { routeSegments } from '../lib/segments'
import { clean, isBlank, LIMITS } from '../lib/validate'
import type { Stop } from '../types'

export default function Route() {
  const { stops, days, stopOn, flights } = useTrip()
  const card = usePlaceCardLabel()
  const [addingFlight, setAddingFlight] = useState(false)
  const segments = routeSegments(days, stopOn)
  const [editing, setEditing] = useState<Stop | 'new' | null>(null)
  const [hotelJa, setHotelJa] = useState<{ name: string; lat: number; lon: number } | null>(null)
  const [discovering, setDiscovering] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <section className="card p-5">
        <h2 className="display mb-4 text-xl font-semibold">Route by date</h2>
        <ol className="relative flex flex-col gap-1 border-l border-line pl-5">
          {segments.map((g) => (
            <li key={`${g.start}-${g.stopId}`} className="relative py-1.5">
              <span className={`absolute top-[0.95rem] -left-[1.65rem] h-3 w-3 rounded-full border-2 border-bg ${g.city ? 'bg-accent' : 'bg-surface3'}`} />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className={`font-semibold ${g.city ? '' : 'text-muted'}`}>{g.city || 'No stop set'}</span>
                <span className="text-sm text-muted">{fmtRange(g.start, g.end)}</span>
                <span className="text-xs text-muted">{g.days} {g.days === 1 ? 'day' : 'days'}</span>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">Each date takes its city from the stop that started most recently, so a stop inside another one splits it.</p>
      </section>
      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-2xl font-semibold">Flights</h2>
          <button className="btn btn-sm" onClick={() => setAddingFlight(true)}>
            <Icon name="plus" className="h-4 w-4" /> Add flight
          </button>
        </div>
        {flights.length === 0 ? (
          <button className="card flex w-full flex-col items-center gap-1 border-dashed p-6 text-muted transition active:scale-[0.99] lg:hover:text-fg" onClick={() => setAddingFlight(true)}>
            <span className="text-3xl">✈️</span>
            <span className="font-medium">Add your flights</span>
            <span className="text-xs">Live status, times in each airport's local time, and reminders in your calendar</span>
          </button>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {flights.map((f) => (
              <FlightCard key={f.id} flight={f} />
            ))}
          </div>
        )}
      </section>

      <Transfers />

      <h2 className="display -mb-2 text-2xl font-semibold">Stops</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stops.map((s, n) => (
          <StopCard key={s.id} stop={s} n={n} onEdit={() => setEditing(s)} onDiscover={() => setDiscovering(s.city)} onJapanese={card && s.accommodation ? async () => {
              const at = await findStay(s.accommodation!, s.address, s.city)
              if (at) setHotelJa({ name: s.accommodation!, ...at })
              else toast('Could not find the hotel on the map', 'error')
            } : undefined} />
        ))}
        <button className="card flex min-h-40 flex-col items-center justify-center gap-2 border-dashed text-muted transition active:scale-[0.98] lg:hover:text-fg" onClick={() => setEditing('new')}>
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface2">
            <Icon name="plus" />
          </span>
          <span className="font-medium">Add stop</span>
        </button>
      </div>
      {hotelJa && <PlaceCard name={hotelJa.name} lat={hotelJa.lat} lon={hotelJa.lon} onClose={() => setHotelJa(null)} />}
      {addingFlight && <FlightSheet onClose={() => setAddingFlight(false)} />}
      {discovering && <Discover city={discovering} onClose={() => setDiscovering(null)} />}
      {editing && <StopForm stop={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function StopCard({ stop: s, n, onEdit, onDiscover, onJapanese }: { stop: Stop; n: number; onEdit: () => void; onDiscover: () => void; onJapanese?: () => void }) {
  const { ideas } = useTrip()
  const card = usePlaceCardLabel()
  const photo = useCityImage(s.city)
  const nights = diffDays(s.startDate, s.endDate)
  const count = ideas.filter((i) => i.city === s.city && !i.scheduledDay).length

  return (
    <div className="card flex flex-col overflow-hidden">
      {photo && (
        <div className="relative h-28">
          <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
          <span className="absolute inset-0" style={{ background: 'linear-gradient(to top, var(--surface), transparent 70%)' }} />
        </div>
      )}
      <button className={`flex flex-1 flex-col gap-3 p-5 text-left transition active:opacity-80 ${photo ? '-mt-8 relative' : ''}`} onClick={onEdit}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold tracking-[0.12em] text-accent uppercase">Stop {n + 1}</div>
            <h2 className="display text-3xl font-semibold">{s.city}</h2>
          </div>
          <span className="rounded-full bg-surface2 px-3 py-1 text-xs font-semibold text-muted">
            {nights === 0 ? 'Day trip' : `${nights} ${nights === 1 ? 'night' : 'nights'}`}
          </span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted">
          <Icon name="calendar" className="h-4 w-4" /> {fmtRange(s.startDate, s.endDate)}
        </div>
        {s.accommodation && (
          <div className="flex items-center gap-2 text-sm">
            <Icon name="bed" className="h-4 w-4 text-muted" /> {s.accommodation}
            {s.bookingRef && <span className="font-mono text-xs text-muted">· {s.bookingRef}</span>}
          </div>
        )}
        {s.accommodation && (s.checkIn || s.checkOut) && (
          <div className="flex items-center gap-2 text-xs text-muted">
            <Icon name="clock" className="h-4 w-4" /> {[s.checkIn && `Check in from ${s.checkIn}`, s.checkOut && `out by ${s.checkOut}`].filter(Boolean).join(' · ')}
          </div>
        )}
      </button>
      <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3 text-xs text-muted">
        <span>
          {count} unscheduled {count === 1 ? 'idea' : 'ideas'}
        </span>
        <span className="flex gap-2">
          {onJapanese && (
            <button className="btn btn-sm px-2.5 text-[13px]" onClick={onJapanese} aria-label={`${card?.short ?? 'Show'}: ${(card?.label ?? 'show').toLowerCase()} for the hotel`}>
              {card?.short}
            </button>
          )}
          <button className="btn btn-sm" onClick={onDiscover}>
            <Icon name="sparkle" className="h-4 w-4 text-accent" /> Discover
          </button>
        </span>
      </div>
    </div>
  )
}

function StopForm({ stop, onClose }: { stop?: Stop; onClose: () => void }) {
  const { trip, stops } = useTrip()
  const [city, setCity] = useState(stop?.city ?? '')
  const [startDate, setStart] = useState(stop?.startDate ?? trip.startDate)
  const [endDate, setEnd] = useState(stop?.endDate ?? trip.endDate)
  const [accommodation, setAcc] = useState(stop?.accommodation ?? '')
  const [address, setAddr] = useState(stop?.address ?? '')
  const [bookingRef, setRef] = useState(stop?.bookingRef ?? '')
  const [checkIn, setCheckIn] = useState(stop?.checkIn ?? '')
  const [checkOut, setCheckOut] = useState(stop?.checkOut ?? '')

  const problem = isBlank(city)
    ? ''
    : endDate < startDate
      ? 'It ends before it starts.'
      : startDate < trip.startDate || endDate > trip.endDate
        ? `Keep it within the trip, ${fmtRange(trip.startDate, trip.endDate)}. Change the trip dates first if you need more.`
        : ''
  // sharing a changeover day is normal; a real overlap is worth a look but not worth refusing
  const clash = stops.find((o) => o.id !== stop?.id && o.startDate < endDate && startDate < o.endDate)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (isBlank(city) || problem) return
    const stay = clean(accommodation, LIMITS.accommodation)
    saveStop(trip.id, stop?.id ?? newStopRef(trip.id).id, {
      city: clean(city, LIMITS.city),
      startDate,
      endDate,
      accommodation: stay,
      address: clean(address, LIMITS.address),
      bookingRef: clean(bookingRef, LIMITS.bookingRef),
      checkIn: stay ? checkIn : '',
      checkOut: stay ? checkOut : '',
    })
    onClose()
  }

  const remove = () => {
    if (stop && window.confirm(`Delete ${stop.city}?`)) {
      removeStop(trip.id, stop.id)
      onClose()
    }
  }

  return (
    <Sheet title={stop ? 'Edit stop' : 'Add stop'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <input className="input min-h-14 text-lg font-medium" required maxLength={LIMITS.city} autoFocus={!stop} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
        <div className="flex flex-col gap-3">
          <DateField label="From" value={startDate} min={trip.startDate} max={trip.endDate} onChange={(v) => { setStart(v); if (endDate < v) setEnd(v) }} />
          <DateField label="To" value={endDate} min={startDate} max={trip.endDate} onChange={setEnd} />
        </div>
        <input className="input" maxLength={LIMITS.accommodation} placeholder="Accommodation (optional)" value={accommodation} onChange={(e) => setAcc(e.target.value)} />
        <input className="input" maxLength={LIMITS.address} placeholder="Address" value={address} onChange={(e) => setAddr(e.target.value)} />
        <input className="input" maxLength={LIMITS.bookingRef} placeholder="Booking ref" value={bookingRef} onChange={(e) => setRef(e.target.value)} />
        {accommodation.trim() && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="label">Check in from</span>
              <TimeSelect value={checkIn} onChange={setCheckIn} from={12} to={24} />
            </div>
            <div>
              <span className="label">Check out by</span>
              <TimeSelect value={checkOut} onChange={setCheckOut} from={6} to={14} />
            </div>
          </div>
        )}
        {problem && <p className="text-sm text-accent">{problem}</p>}
        {!problem && clash && <p className="text-sm text-muted">This overlaps {clash.city} ({fmtRange(clash.startDate, clash.endDate)}). Fine if that is on purpose.</p>}
        <button className="btn btn-primary min-h-13 text-base" type="submit" disabled={isBlank(city) || Boolean(problem)}>
          Save
        </button>
        {stop && (
          <button type="button" className="btn btn-ghost text-accent" onClick={remove}>
            <Icon name="trash" className="h-4 w-4" /> Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}

// A dropdown of times every half hour in the usual range for the job, with a blank for "not sure yet".
function TimeSelect({ value, onChange, from, to }: { value: string; onChange: (v: string) => void; from: number; to: number }) {
  const times: string[] = []
  for (let h = from; h < to; h++) for (const m of ['00', '30']) times.push(`${String(h).padStart(2, '0')}:${m}`)
  // keep a time that was typed in elsewhere visible even if it is outside the range
  if (value && !times.includes(value)) times.push(value)
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Not set</option>
      {times.sort().map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  )
}
