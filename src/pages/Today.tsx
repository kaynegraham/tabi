import { Suspense, useState } from 'react'
import { useTrip } from '../trip'
import { diffDays } from '../lib/dates'
import { itemsOn, nextOrder } from '../lib/schedule'
import { scheduleIdea } from '../lib/db'
import { priority } from '../lib/constants'
import ScheduledItem from '../components/ScheduledItem'
import IdeaCard from '../components/IdeaCard'
import IdeaForm from '../components/IdeaForm'
import Icon from '../components/Icon'
import WeatherChip from '../components/WeatherChip'
import FlightRow, { flightsOn } from '../components/FlightRow'
import { LastTrain } from '../components/TodayExtras'
import HereSheet from '../components/HereSheet'
import TrainSheet, { TrainRow, trainsOn } from '../components/TrainSheet'
import { directionsUrl, epochIn, untilText } from '../lib/transport'
import PreTrip from '../components/PreTrip'
import TripOver from '../components/TripOver'
import Tomorrow from '../components/Tomorrow'
import StayLink from '../components/StayLink'
import { SpendSheet } from './Money'
import TravellingWith from '../components/TravellingWith'
import NowNext from '../components/NowNext'
import { useAuth } from '../auth'
import { useRate } from '../lib/fx'
import { distanceKm, fmtDistance, type Coords } from '../lib/geo'
import type { Idea, Train } from '../types'

const hero = { background: 'linear-gradient(135deg, var(--accent), var(--accent-2))', boxShadow: '0 24px 50px -24px color-mix(in srgb, var(--accent) 80%, transparent)' }

export default function Today() {
  const { trip, ideas, days, today, cityOn, staysOn, weatherOn, flights, trains, pack, money } = useTrip()
  const [booking, setBooking] = useState<Train | null>(null)
  const [dropping, setDropping] = useState(false)
  const [editing, setEditing] = useState<Idea | null>(null)
  const [here, setHere] = useState<Coords | null>(null)
  const [locating, setLocating] = useState(false)
  const [spending, setSpending] = useState(false)
  const [slip, setSlip] = useState(false)
  const { user } = useAuth()
  const fx = useRate(money.pair)
  const TodaySheet = pack?.todayButton?.Sheet
  const Alert = pack?.todayAlert

  const locate = () => {
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere({ lat: p.coords.latitude, lon: p.coords.longitude })
        setLocating(false)
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }
  const away = (i: Idea) => (here && i.lat !== undefined && i.lon !== undefined ? distanceKm(here, { lat: i.lat, lon: i.lon }) : null)

  const untilStart = diffDays(today, trip.startDate)
  const dayNo = diffDays(trip.startDate, today) + 1
  const unscheduled = ideas.filter((i) => !i.scheduledDay)

  if (untilStart > 0) return <PreTrip />

  if (dayNo > days.length) return <TripOver />

  const city = cityOn(today)
  const stays = staysOn(today)
  const plan = itemsOn(ideas, today)
  const doneCount = plan.filter((i) => i.done).length
  const w = weatherOn(today)
  const hello = pack?.greeting?.(Number(new Intl.DateTimeFormat('en-GB', { timeZone: trip.timezone, hour: '2-digit', hour12: false }).format(new Date())) % 24)
  const nearby = unscheduled
    .filter((i) => !city || i.city === city)
    .sort((a, b) => {
      const da = away(a)
      const db = away(b)
      if (da !== null && db !== null) return da - db
      if (da !== null) return -1
      if (db !== null) return 1
      return priority(a.priority).rank - priority(b.priority).rank || b.createdAt - a.createdAt
    })

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-10">
      <div className="flex flex-col gap-8">
        <div className="relative overflow-hidden rounded-[2rem] p-6 text-white lg:p-8" style={hero}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-semibold tracking-[0.14em] uppercase opacity-80">Day</div>
              <div className="display text-7xl leading-none font-semibold lg:text-8xl">
                {dayNo}
                <span className="text-3xl font-medium opacity-70 lg:text-4xl"> / {days.length}</span>
              </div>
            </div>
            {city && <span className="rounded-full bg-black/25 px-4 py-1.5 text-sm font-semibold backdrop-blur">{city}</span>}
          </div>
          <div className="mt-3 flex items-center gap-3 text-sm">
            {hello && (
              <span title={`${hello.reading}, ${hello.meaning}`}>
                <b className="text-base">{hello.text}</b> <span className="opacity-80">{hello.reading}</span>
              </span>
            )}
            {TodaySheet && (
              <button className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold backdrop-blur" onClick={() => setSlip(true)}>
                {pack!.todayButton!.label}
              </button>
            )}
          </div>
          {plan.length > 0 && doneCount === plan.length && (
            <span className="absolute right-5 bottom-5 flex h-16 w-16 rotate-[-12deg] items-center justify-center rounded-lg border-4 border-white/90 text-3xl font-bold text-white/95 [text-shadow:0_0_1px_#fff]" title="All done today">
              完
            </span>
          )}
          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-black/25">
            <div className="h-full rounded-full bg-white" style={{ width: `${(dayNo / days.length) * 100}%` }} />
          </div>
          {w && (
            <div className="mt-4 flex items-center gap-3">
              <WeatherChip w={w} className="text-sm" />
              {w.wet && <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-semibold">Rain likely</span>}
            </div>
          )}
          {stays.map((st) => (
            <div key={st.id} className="mt-3 flex items-center gap-2 text-sm opacity-90">
              <StayLink name={st.accommodation!} icon="h-4 w-4" className="font-semibold underline-offset-2 hover:underline lg:hover:text-white" />
              {st.address && <span className="min-w-0 truncate">{st.address}</span>}
            </div>
          ))}
        </div>

        <TravellingWith />

        <div className="grid grid-cols-2 gap-2">
          <button className="guest-hide btn min-h-12" onClick={() => setSpending(true)}>
            <Icon name="coin" className="h-5 w-5" /> Log a spend
          </button>
          <button className="guest-hide btn min-h-12" onClick={() => setDropping(true)}>
            <Icon name="pin" className="h-5 w-5" /> I am here
          </button>
        </div>
        {dropping && <HereSheet day={today} onClose={() => setDropping(false)} />}

        {Alert && (
          <Suspense fallback={null}>
            <Alert city={cityOn(today)} />
          </Suspense>
        )}

        <NowNext />

        <LastTrain city={cityOn(today)} hotel={staysOn(today)[0]?.accommodation} />

        {flightsOn(flights, today).length > 0 && (
          <section>
            <h2 className="display mb-3 text-2xl font-semibold">Flights</h2>
            <div className="flex flex-col gap-2">
              {flightsOn(flights, today).map(({ flight, leg }) => (
                <FlightRow key={flight.id + leg} flight={flight} leg={leg} />
              ))}
            </div>
          </section>
        )}

        {trainsOn(trains, today).length > 0 && (
          <section>
            <h2 className="display mb-3 text-2xl font-semibold">Getting around</h2>
            <div className="flex flex-col gap-2">
              {trainsOn(trains, today).map((t) => {
                const left = t.time ? epochIn(trip.timezone, t.date, t.time) - Date.now() : null
                return (
                  <div key={t.id}>
                    <TrainRow train={t} onOpen={() => setBooking(t)} />
                    <div className="mt-1 flex items-center gap-3 px-3 text-xs text-muted">
                      {left !== null && <span className={left > 0 ? 'font-semibold text-accent' : ''}>{left > 0 ? `Leaves in ${untilText(left)}` : 'Departed'}</span>}
                      <a className="font-medium text-accent" href={directionsUrl(t)} target="_blank" rel="noreferrer">
                        Directions
                      </a>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}
        {booking && <TrainSheet existing={booking} onClose={() => setBooking(null)} />}

        <section>
          <div className="mb-3 flex items-end justify-between">
            <h2 className="display text-2xl font-semibold">Today's plan</h2>
            {plan.length > 0 && <span className="text-sm text-muted">{doneCount} of {plan.length} done</span>}
          </div>
          <div className="flex flex-col gap-2">
            {plan.length === 0 && (
              <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Nothing planned. Pick something from the ideas below.
              </p>
            )}
            {plan.map((i) => (
              <ScheduledItem key={i.id} idea={i} />
            ))}
          </div>
        </section>
      </div>

      <div className="flex flex-col gap-8">
      <Tomorrow />
      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-2xl font-semibold">Nearby ideas</h2>
          <button className="btn btn-sm" onClick={locate} disabled={locating}>
            <Icon name="pin" className="h-4 w-4" /> {here ? 'Sorted by distance' : locating ? 'Locating…' : 'Near me'}
          </button>
        </div>
        <div className="flex flex-col gap-3">
          {nearby.length === 0 && (
            <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
              No unscheduled ideas here. Tap Add when you spot something.
            </p>
          )}
          {nearby.map((i) => (
            <IdeaCard
              key={i.id}
              idea={i}
              onEdit={() => setEditing(i)}
              distance={away(i) !== null ? fmtDistance(away(i)!) : undefined}
              actions={
                <button className="btn btn-sm" onClick={() => scheduleIdea(trip.id, i.id, today, nextOrder(ideas, today))}>
                  <Icon name="plus" className="h-4 w-4" /> Today
                </button>
              }
            />
          ))}
        </div>
      </section>
      </div>

      {slip && TodaySheet && (
        <Suspense fallback={null}>
          <TodaySheet uid={user!.uid} onClose={() => setSlip(false)} />
        </Suspense>
      )}
      {spending && <SpendSheet existing={null} rate={fx.rate} onClose={() => setSpending(false)} />}
      {editing && <IdeaForm idea={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
