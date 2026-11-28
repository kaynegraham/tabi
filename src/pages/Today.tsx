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
  // the weekday in the local language, when the destination pack has one (土曜日 in Japan)
  const localDay = pack?.phrases ? new Intl.DateTimeFormat(pack.phrases.speech, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`)) : ''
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
        <section className="relative" aria-label={`Day ${dayNo} of ${days.length}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm text-muted">
            <span className="kicker">{localDay ? <span className="kanji text-sm normal-case tracking-normal">{localDay}</span> : 'Day'}</span>
            {city && <span className="text-fg">{city}</span>}
          </div>
          <div className="mt-1 flex items-end gap-3">
            <span className="display text-[8.5rem] leading-[0.82] lg:text-[10rem]">{dayNo}</span>
            <span className="pb-3">
              <span className="display block text-3xl text-muted">of {days.length}</span>
              {hello && (
                <span className="mt-1 block text-sm text-muted" title={`${hello.reading}, ${hello.meaning}`}>
                  <span className="kanji text-fg">{hello.text}</span> {hello.reading}
                </span>
              )}
            </span>
          </div>
          {plan.length > 0 && doneCount === plan.length && (
            <span className="kanji absolute top-6 right-0 flex h-14 w-14 rotate-[-8deg] items-center justify-center rounded-md border-2 border-accent text-2xl text-accent" title="All done today">
              完
            </span>
          )}
          <div className="mt-5 h-px bg-line">
            <div className="h-px bg-accent" style={{ width: `${(dayNo / days.length) * 100}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
            {w && <WeatherChip w={w} className="text-sm" />}
            {w?.wet && <span>Rain likely</span>}
            {TodaySheet && (
              <button className="chip min-h-8" onClick={() => setSlip(true)}>
                {pack!.todayButton!.label}
              </button>
            )}
          </div>
          {stays.map((st) => (
            <div key={st.id} className="mt-3 flex items-center gap-2 text-sm">
              <StayLink name={st.accommodation!} icon="h-4 w-4" className="font-medium underline-offset-2 hover:underline" />
              {st.address && <span className="min-w-0 truncate text-muted">{st.address}</span>}
            </div>
          ))}
        </section>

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
