import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import { fmtDay, fmtShortRange } from '../lib/dates'
import { clock, depAt, depInstant, zonedToUtc } from '../lib/flights'
import { isConfigured, lastSync } from '../lib/gcal'
import { itemsOn } from '../lib/schedule'
import { routeSegments } from '../lib/segments'
import { priority } from '../lib/constants'
import { useCityImage } from '../lib/useCityImage'
import AutoPlan from './AutoPlan'
import Countdown from './Countdown'
import TravellingWith from './TravellingWith'
import EditTripSheet from './EditTripSheet'
import Discover from './Discover'
import FlightRow from './FlightRow'
import FlightSheet from './FlightSheet'
import Icon, { type IconName } from './Icon'
import IdeaForm from './IdeaForm'
import IdeaThumb from './IdeaThumb'
import type { Idea } from '../types'

const hero = {
  background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
  boxShadow: '0 24px 50px -24px color-mix(in srgb, var(--accent) 80%, transparent)',
}

export default function PreTrip() {
  const { trip, ideas, days, flights, stops, stopsFull, stopOn, cityOn } = useTrip()
  const upcoming = flights.find((f) => depInstant(f) > Date.now())
  const [mode, setMode] = useState<'trip' | 'flight'>(upcoming ? 'flight' : 'trip')
  const [sheet, setSheet] = useState<'discover' | 'auto' | 'flight' | null>(null)
  const [editingTrip, setEditingTrip] = useState(false)
  const [editing, setEditing] = useState<Idea | null>(null)

  const tripStart = zonedToUtc(`${trip.startDate}T00:00`, trip.timezone)
  const flightMode = mode === 'flight' && Boolean(upcoming)
  const target = flightMode ? depInstant(upcoming!) : tripStart

  // ---- how ready is the plan
  const covered = days.filter((d) => cityOn(d)).length
  const planned = days.filter((d) => itemsOn(ideas, d).length > 0).length
  const withHotel = stopsFull.filter((s) => s.accommodation).length
  const synced = isConfigured ? lastSync(trip.id) : null
  const go = (path: string) => `/t/${trip.id}/${path}`
  const checks: { icon: IconName; label: string; detail: string; score: number; to: string }[] = [
    { icon: 'route', label: 'Flights', detail: flights.length ? `${flights.length} added` : 'Add your flights', score: flights.length ? 1 : 0, to: go('route') },
    { icon: 'pin', label: 'Route', detail: `${covered} of ${days.length} days have a stop`, score: covered / days.length, to: go('route') },
    { icon: 'bed', label: 'Hotels', detail: stops.length ? `${withHotel} of ${stops.length} stops have a hotel` : 'Add stops first', score: stops.length ? withHotel / stops.length : 0, to: go('route') },
    { icon: 'ideas', label: 'Ideas', detail: ideas.length ? `${ideas.length} saved` : 'Nothing saved yet', score: Math.min(1, ideas.length / 10), to: go('ideas') },
    { icon: 'calendar', label: 'Days planned', detail: `${planned} of ${days.length} days have plans`, score: planned / days.length, to: go('days') },
    ...(isConfigured ? [{ icon: 'check' as IconName, label: 'Google Calendar', detail: synced ? `Synced ${new Date(synced.at).toLocaleDateString()}` : 'Not synced yet', score: synced ? 1 : 0, to: go('days') }] : []),
  ]
  const pct = Math.round((checks.reduce((n, c) => n + c.score, 0) / checks.length) * 100)

  const segments = routeSegments(days, stopOn).filter((g) => g.city)
  const top = ideas
    .filter((i) => !i.scheduledDay)
    .sort((a, b) => priority(a.priority).rank - priority(b.priority).rank || b.createdAt - a.createdAt)
    .slice(0, 4)

  const actions: { icon: IconName; label: string; run: () => void }[] = [
    { icon: 'plus', label: 'Add idea', run: () => setEditing({} as Idea) },
    { icon: 'sparkle', label: 'Discover', run: () => setSheet('discover') },
    { icon: 'calendar', label: 'Auto-fill days', run: () => setSheet('auto') },
    { icon: 'route', label: 'Add flight', run: () => setSheet('flight') },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        {/* countdown */}
        <div className="relative overflow-hidden rounded-[2rem] p-6 text-white lg:p-8" style={hero}>
          <div className="pointer-events-none absolute -top-16 -right-16 h-64 w-64 animate-[orb-drift_9s_ease-in-out_infinite] rounded-full bg-white/15 blur-sm" />
          <div className="pointer-events-none absolute -right-4 top-10 h-28 w-28 animate-[orb-drift_7s_ease-in-out_infinite] rounded-full bg-white/20" />
          <div className="relative">
            <div className="mb-5 flex gap-2">
              <button className={`rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition ${!flightMode ? 'bg-white text-black' : 'bg-black/20'}`} onClick={() => setMode('trip')}>
                Trip starts
              </button>
              {upcoming && (
                <button className={`rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition ${flightMode ? 'bg-white text-black' : 'bg-black/20'}`} onClick={() => setMode('flight')}>
                  Your flight
                </button>
              )}
            </div>
            <Countdown target={target} />
            <p className="mt-5 text-lg font-medium">
              {flightMode ? `${upcoming!.number} ${upcoming!.fromIata ?? ''} → ${upcoming!.toIata ?? ''}` : `until ${trip.name}`}
            </p>
            <p className="text-sm opacity-85">
              {flightMode
                ? `Departs ${fmtDay((depAt(upcoming!) ?? upcoming!.date).slice(0, 10))}${depAt(upcoming!) ? ` at ${clock(depAt(upcoming!))}` : ''}${upcoming!.fromCity ? `, ${upcoming!.fromCity} time` : ''}`
                : `Starts ${fmtDay(trip.startDate)} · ${days.length} days · ${segments.map((g) => g.city).filter((c, i, a) => a.indexOf(c) === i).join(', ') || 'route not set yet'}`}
            </p>
            <button className="mt-3 rounded-full bg-black/20 px-3.5 py-1.5 text-xs font-semibold" onClick={() => setEditingTrip(true)}>
              Edit dates
            </button>
          </div>
        </div>

        <TravellingWith />

        {/* quick actions */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map((a) => (
            <button key={a.label} className="card flex flex-col items-center gap-2 p-4 text-sm font-semibold transition active:scale-95 lg:hover:-translate-y-0.5" onClick={a.run}>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/12 text-accent">
                <Icon name={a.icon} />
              </span>
              {a.label}
            </button>
          ))}
        </div>

        {/* route strip */}
        {segments.length > 0 && (
          <section className="min-w-0">
            <div className="mb-3 flex items-end justify-between">
              <h2 className="display text-2xl font-semibold">Your route</h2>
              <Link to={go('route')} className="text-sm text-muted">
                Edit
              </Link>
            </div>
            <div className="scroll-x -mx-4 snap-x px-4 lg:mx-0 lg:px-0">
              {segments.map((g) => (
                <CityTile key={`${g.start}-${g.stopId}`} city={g.city} range={fmtShortRange(g.start, g.end)} days={g.days} to={go('route')} />
              ))}
            </div>
          </section>
        )}

        {upcoming && (
          <section>
            <h2 className="display mb-3 text-2xl font-semibold">Next flight</h2>
            <FlightRow flight={upcoming} leg="dep" />
          </section>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {/* readiness */}
        <section className="card p-5">
          <div className="mb-4 flex items-center gap-4">
            <Ring pct={pct} />
            <div>
              <h2 className="display text-xl font-semibold">Trip planning</h2>
              <p className="text-sm text-muted">{pct >= 100 ? 'All set. Have a ripper.' : 'Tap an item to work on it'}</p>
            </div>
          </div>
          <ul className="flex flex-col gap-1">
            {checks.map((c) => (
              <li key={c.label}>
                <Link to={c.to} className="flex items-center gap-3 rounded-2xl p-2.5 transition active:bg-surface2 lg:hover:bg-surface2">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${c.score >= 1 ? 'bg-ok/15 text-ok' : 'bg-surface2 text-muted'}`}>
                    <Icon name={c.score >= 1 ? 'check' : c.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{c.label}</span>
                    <span className="block truncate text-xs text-muted">{c.detail}</span>
                  </span>
                  <span className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-surface3">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(c.score * 100)}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* top of the list */}
        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="display text-2xl font-semibold">Top of your list</h2>
            <Link to={go('ideas')} className="text-sm text-muted">
              All ideas
            </Link>
          </div>
          {top.length === 0 ? (
            <button className="card flex w-full flex-col items-center gap-1 border-dashed p-6 text-muted transition active:scale-[0.99]" onClick={() => setSheet('discover')}>
              <span className="text-3xl">💡</span>
              <span className="font-medium">Nothing saved yet</span>
              <span className="text-xs">Tap to find places worth going to</span>
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              {top.map((i) => (
                <button key={i.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 text-left transition active:scale-[0.99]" onClick={() => setEditing(i)}>
                  <IdeaThumb idea={i} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{i.title}</span>
                    <span className="block truncate text-xs text-muted">{i.city}</span>
                  </span>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${i.priority === 'must' ? 'bg-accent' : i.priority === 'keen' ? 'bg-keen' : 'bg-maybe'}`} />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {editingTrip && <EditTripSheet onClose={() => setEditingTrip(false)} />}
      {sheet === 'discover' && <Discover onClose={() => setSheet(null)} />}
      {sheet === 'auto' && <AutoPlan onClose={() => setSheet(null)} />}
      {sheet === 'flight' && <FlightSheet onClose={() => setSheet(null)} />}
      {editing && <IdeaForm idea={editing.id ? editing : undefined} defaultCity={stops[0]?.city ?? ''} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Ring({ pct }: { pct: number }) {
  const r = 28
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-[4.5rem] w-[4.5rem] shrink-0">
      <svg viewBox="0 0 72 72" className="-rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--surface3)" strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: 'stroke-dashoffset .8s ease' }}
        />
      </svg>
      <span className="display absolute inset-0 flex items-center justify-center text-lg font-semibold">{pct}%</span>
    </div>
  )
}

function CityTile({ city, range, days, to }: { city: string; range: string; days: number; to: string }) {
  const photo = useCityImage(city)
  return (
    <Link
      to={to}
      className="relative flex h-36 w-40 shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl border border-line bg-surface2 p-3 text-white transition active:scale-95"
      style={photo ? { background: `linear-gradient(to top, rgba(0,0,0,.7), rgba(0,0,0,.05) 65%), url(${photo}) center / cover` } : undefined}
    >
      <span className="display text-xl leading-tight font-semibold">{city}</span>
      <span className="text-xs opacity-90">{range}</span>
      <span className="text-[11px] opacity-75">
        {days} {days === 1 ? 'day' : 'days'}
      </span>
    </Link>
  )
}
