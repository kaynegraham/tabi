import { useEffect, useState, type FormEvent } from 'react'
import { useTrip } from '../trip'
import { newFlightRef, removeFlight, saveFlight } from '../lib/db'
import { AIRPORT_TZ } from '../lib/airports'
import { clock, durationMinutes, fmtDuration, lookupFlight, normalizeNumber, statusInfo, validNumber, zonedToUtc, type Lookup } from '../lib/flights'
import { clean, LIMITS } from '../lib/validate'
import { addDays } from '../lib/dates'
import { toast } from '../lib/toast'
import DateField from './DateField'
import Icon from './Icon'
import Sheet from './Sheet'
import type { Flight } from '../types'

const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []

export default function FlightSheet({ flight, onClose }: { flight?: Flight; onClose: () => void }) {
  const { trip, stops } = useTrip()
  const [number, setNumber] = useState(flight?.number ?? '')
  const [date, setDate] = useState(flight?.date ?? '')
  const [bookingRef, setRef] = useState(flight?.bookingRef ?? '')
  const [notes, setNotes] = useState(flight?.notes ?? '')
  const [looked, setLooked] = useState<Lookup | null>(null)
  const [state, setState] = useState<'idle' | 'searching' | 'found' | 'not-found' | 'not-configured' | 'quota' | 'failed'>('idle')

  // manual details, used when the live lookup is unavailable or the flight is not found
  const [from, setFrom] = useState(flight?.fromIata ?? '')
  const [to, setTo] = useState(flight?.toIata ?? '')
  const [depTime, setDepTime] = useState(clock(flight?.depLocal))
  const [arrDate, setArrDate] = useState(flight?.arrLocal?.slice(0, 10) ?? '')
  const [arrTime, setArrTime] = useState(clock(flight?.arrLocal))
  const [fromTz, setFromTz] = useState(flight?.fromTz ?? '')
  const [toTz, setToTz] = useState(flight?.toTz ?? '')

  useEffect(() => {
    if (!validNumber(number) || !date) {
      setState('idle')
      setLooked(null)
      return
    }
    const ac = new AbortController()
    setState('searching')
    const t = setTimeout(async () => {
      const r = await lookupFlight(number, date, ac.signal)
      if (ac.signal.aborted) return
      if ('flight' in r) {
        setLooked(r.flight)
        setState('found')
      } else {
        setLooked(null)
        setState(r.error)
      }
    }, 600)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [number, date])

  const manual = state === 'not-found' || state === 'not-configured' || state === 'quota' || state === 'failed' || (state === 'idle' && Boolean(flight))
  const tzOf = (iata: string, picked: string) => AIRPORT_TZ[iata.toUpperCase()]?.tz ?? picked
  const cityOf = (iata: string) => AIRPORT_TZ[iata.toUpperCase()]?.city
  const needFromTz = manual && from.length === 3 && !AIRPORT_TZ[from.toUpperCase()]
  const needToTz = manual && to.length === 3 && !AIRPORT_TZ[to.toUpperCase()]

  // Times are local to each airport, so the check works in real time: a flight west can land "before" it took off.
  const problem = (() => {
    if (!manual) return ''
    const bad = [from, to].find((c) => c.trim() && !/^[A-Za-z]{3}$/.test(c.trim()))
    if (bad) return `${bad.toUpperCase()} is not an airport code. Codes are three letters, like PER or NRT.`
    const fz = tzOf(from, fromTz)
    const tz = tzOf(to, toTz)
    if (!date || !depTime || !arrTime || !fz || !tz) return ''
    const minutes = (zonedToUtc(`${arrDate || date}T${arrTime}`, tz) - zonedToUtc(`${date}T${depTime}`, fz)) / 6e4
    if (minutes <= 0) return 'It lands before it takes off. Check the times, and set the arrival date if it lands the next day.'
    if (minutes > 24 * 60) return `That is a ${fmtDuration(Math.round(minutes))} flight. Check the arrival date and times.`
    return ''
  })()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    const n = normalizeNumber(number)
    const base = { number: n, date, bookingRef: clean(bookingRef, LIMITS.bookingRef), notes: notes.trim().slice(0, LIMITS.flightNotes) }
    if (looked) {
      saveFlight(trip.id, flight?.id ?? newFlightRef(trip.id).id, { ...looked, ...base, depRevised: looked.depRevised ?? '', arrRevised: looked.arrRevised ?? '', checkedAt: Date.now() })
    } else {
      const fi = from.trim().toUpperCase()
      const ti = to.trim().toUpperCase()
      saveFlight(trip.id, flight?.id ?? newFlightRef(trip.id).id, {
        ...base,
        fromIata: fi,
        toIata: ti,
        fromCity: cityOf(fi) ?? '',
        toCity: cityOf(ti) ?? '',
        fromTz: tzOf(fi, fromTz) || trip.timezone,
        toTz: tzOf(ti, toTz) || trip.timezone,
        depLocal: depTime ? `${date}T${depTime}` : '',
        arrLocal: arrTime && (arrDate || date) ? `${arrDate || date}T${arrTime}` : '',
      })
    }
    toast(`Saved ${n}`)
    onClose()
  }

  const remove = () => {
    if (flight && window.confirm(`Delete ${flight.number}?`)) {
      removeFlight(trip.id, flight.id)
      onClose()
    }
  }

  const f = looked as Flight | null
  const mins = f ? durationMinutes(f) : null
  const homeCity = stops[0]?.city

  return (
    <Sheet title={flight ? 'Edit flight' : 'Add flight'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div>
          <label className="label" htmlFor="fl-number">
            Flight number
          </label>
          <input
            id="fl-number"
            className="input min-h-14 text-lg font-semibold tracking-wide uppercase"
            required
            autoFocus={!flight}
            autoCapitalize="characters"
            placeholder="e.g. NH880"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>
        <DateField label="Departure date (local)" value={date} start={trip.startDate} onChange={setDate} />

        {state === 'searching' && <p className="text-sm text-muted">Looking up the flight…</p>}
        {state === 'found' && f && (
          <div className="rounded-2xl border border-line bg-surface2 p-4">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-ok">
              <Icon name="check" className="h-4 w-4" /> Found {f.airline ? `${f.airline} ` : ''}
              {f.number}
            </div>
            <div className="text-lg font-semibold">
              {f.fromIata} {clock(f.depLocal)} → {f.toIata} {clock(f.arrLocal)}
            </div>
            <div className="text-sm text-muted">
              {[f.fromCity && f.toCity && `${f.fromCity} to ${f.toCity}`, mins && fmtDuration(mins), statusInfo(f)?.label].filter(Boolean).join(' · ')}
            </div>
          </div>
        )}
        {state === 'not-found' && <p className="rounded-xl bg-keen/10 px-3 py-2 text-sm text-keen">No flight with that number on that date. Check them, or enter the details below by hand.</p>}
        {state === 'not-configured' && <p className="rounded-xl bg-surface2 px-3 py-2 text-sm text-muted">Live lookup is not switched on for this site yet, so enter the details by hand. They will update with live status once it is.</p>}
        {state === 'quota' && <p className="rounded-xl bg-keen/10 px-3 py-2 text-sm text-keen">The monthly lookup allowance is used up. Enter the details by hand for now.</p>}
        {state === 'failed' && <p className="rounded-xl bg-keen/10 px-3 py-2 text-sm text-keen">Could not reach the flight service. Enter the details by hand, or try again later.</p>}

        {manual && (
          <div className="flex flex-col gap-3 rounded-2xl border border-line p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="flightsheet-1">From (airport)</label>
                <input id="flightsheet-1" className="input uppercase" maxLength={3} placeholder="PER" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="flightsheet-2">To (airport)</label>
                <input id="flightsheet-2" className="input uppercase" maxLength={3} placeholder="NRT" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
            {(needFromTz || needToTz) && (
              <div className="flex flex-col gap-3">
                {needFromTz && (
                  <select className="input" value={fromTz} onChange={(e) => setFromTz(e.target.value)} aria-label="Departure time zone">
                    <option value="">Departure airport time zone</option>
                    {zones.map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                )}
                {needToTz && (
                  <select className="input" value={toTz} onChange={(e) => setToTz(e.target.value)} aria-label="Arrival time zone">
                    <option value="">Arrival airport time zone</option>
                    {zones.map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
            <div>
              <label className="label" htmlFor="flightsheet-3">Departs (local time)</label>
              <input id="flightsheet-3" className="input" type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} />
            </div>
            <DateField label="Arrives (local date)" value={arrDate || date} min={date ? addDays(date, -1) : undefined} max={date ? addDays(date, 2) : undefined} start={date} onChange={setArrDate} />
            <div>
              <label className="label" htmlFor="flightsheet-4">Arrives (local time)</label>
              <input id="flightsheet-4" className="input" type="time" value={arrTime} onChange={(e) => setArrTime(e.target.value)} />
            </div>
            <p className="text-xs text-muted">Times are local to each airport, as printed on the ticket.</p>
          </div>
        )}

        <div>
          <label className="label" htmlFor="fl-ref">
            Booking reference
          </label>
          <input id="fl-ref" className="input font-mono uppercase" maxLength={LIMITS.bookingRef} placeholder="e.g. 4XK9PQ" value={bookingRef} onChange={(e) => setRef(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="fl-notes">
            Notes
          </label>
          <textarea id="fl-notes" className="input py-3" rows={2} maxLength={LIMITS.flightNotes} placeholder={homeCity ? `Seats, baggage, ${homeCity} transfer…` : 'Seats, baggage…'} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {problem && <p className="text-sm text-accent">{problem}</p>}
        <button className="btn btn-primary min-h-13 text-base" type="submit" disabled={!validNumber(number) || !date || state === 'searching' || Boolean(problem)}>
          Save flight
        </button>
        {flight && (
          <button type="button" className="btn btn-ghost text-accent" onClick={remove}>
            <Icon name="trash" className="h-4 w-4" /> Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}
