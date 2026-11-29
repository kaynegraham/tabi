import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { collection, doc, onSnapshot } from 'firebase/firestore'
import { updateDoc } from './lib/writes'
import { db } from './store'
import { eachDay, stopForDay, todayIn } from './lib/dates'
import { editIdea, saveFlight } from './lib/db'
import { cityImage, findArticle } from './lib/wiki'
import { weatherForRange, type Weather } from './lib/weather'
import { lookupFlight, refreshDue } from './lib/flights'
import { staysOn, withStays } from './lib/stays'
import { findTransfers, type Transfer } from './lib/trains'
import { currencies, destination } from './destinations'
import type { Country } from './destinations/countries'
import type { DestinationPack } from './destinations/types'
import { fmt, homeOf, localOf, type Pair } from './lib/money'
import type { CustomPhrase, Entry, Expense, Flight, Idea, Member, PackItem, Stop, Tip, Train, Trip } from './types'

interface TripState {
  trip: Trip
  ideas: Idea[]
  stops: Stop[]
  // stops with accommodation borrowed from the same city where missing
  stopsFull: Stop[]
  staysOn: (day: string) => Stop[]
  flights: Flight[]
  members: Member[]
  // everyone named anywhere in the trip's data, including people who are not (or are no longer) members
  people: Member[]
  others: Member[]
  expenses: Expense[]
  entries: Entry[]
  packing: PackItem[]
  tips: Tip[]
  trains: Train[]
  phrases: CustomPhrase[]
  transfers: Transfer[]
  today: string
  days: string[]
  cities: string[]
  cityOn: (day: string) => string
  stopOn: (day: string) => Stop | undefined
  weatherOn: (day: string) => Weather | undefined
  // where the trip goes: the country (when known), its pack of extras, and the two currencies money is shown in
  country?: Country
  // every country on the trip, main one first
  countries: Country[]
  countryCode?: string
  pack: DestinationPack | null
  money: Money
}

export interface Money {
  pair: Pair
  local: (n: number) => string
  home: (n: number) => string
  localOf: (e: Expense) => number
  homeOf: (e: Expense) => number
}

const moneyFor = (pair: Pair): Money => ({
  pair,
  local: (n) => fmt(n, pair.local),
  home: (n) => fmt(n, pair.home),
  localOf: (e) => localOf(e, pair),
  homeOf: (e) => homeOf(e, pair),
})

const Ctx = createContext<TripState>(null!)

export const useTrip = () => useContext(Ctx)

const sameName = (a: string, b: string) => Boolean(a && b && (a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase())))

const pick = (w: Record<string, Weather>, days: string[]) => Object.fromEntries(days.filter((d) => w[d]).map((d) => [d, w[d]]))

export function TripProvider({ tripId, children }: { tripId: string; children: ReactNode }) {
  const [trip, setTrip] = useState<Trip | null>(null)
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [stops, setStops] = useState<Stop[]>([])
  const [flights, setFlights] = useState<Flight[]>([])
  const [profiles, setProfiles] = useState<Member[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [packing, setPacking] = useState<PackItem[]>([])
  const [tips, setTips] = useState<Tip[]>([])
  const [trains, setTrains] = useState<Train[]>([])
  const [phrases, setPhrases] = useState<CustomPhrase[]>([])
  const paused = useRef(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [weather, setWeather] = useState<Record<string, Weather>>({})
  const busy = useRef(new Set<string>())
  const coverTried = useRef(false)

  useEffect(() => {
    setStatus('loading')
    setTrip(null)
    const unsubs = [
      onSnapshot(
        doc(db, 'trips', tripId),
        (snap) => {
          if (snap.exists()) {
            setTrip({ id: snap.id, ...snap.data() } as Trip)
            setStatus('ready')
          } else if (!snap.metadata.fromCache) setStatus('missing')
        },
        () => setStatus('missing'),
      ),
      onSnapshot(collection(db, 'trips', tripId, 'ideas'), (snap) =>
        setIdeas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Idea)),
      () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'stops'), (snap) =>
        setStops(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Stop)),
      () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'flights'), (snap) =>
        setFlights(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Flight)),
      () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'members'), (snap) => setProfiles(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Member)), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'expenses'), (snap) => setExpenses(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Expense)), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'journal'), (snap) => setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Entry)), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'tips'), (snap) => setTips(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Tip).sort((a, b) => b.createdAt - a.createdAt)), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'trains'), (snap) => setTrains(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Train).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'phrases'), (snap) => setPhrases(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CustomPhrase)), () => {}),
      onSnapshot(collection(db, 'trips', tripId, 'packing'), (snap) => setPacking(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PackItem)), () => {}),
    ]
    return () => unsubs.forEach((u) => u())
  }, [tripId])

  // Live flight status, checked only when it is due so the free API quota lasts.
  useEffect(() => {
    if (!navigator.onLine || Date.now() < paused.current) return
    const due = flights.filter((f) => refreshDue(f)).slice(0, 3)
    if (due.length === 0) return
    let cancelled = false
    ;(async () => {
      for (const f of due) {
        if (cancelled) return
        const r = await lookupFlight(f.number, f.date)
        if ('flight' in r) {
          const { number: _n, date: _d, ...fresh } = r.flight
          saveFlight(tripId, f.id, { ...(fresh as object), depRevised: fresh.depRevised ?? '', arrRevised: fresh.arrRevised ?? '', number: f.number, date: f.date, checkedAt: Date.now() } as Omit<Flight, 'id'>)
        } else if (r.error === 'not-found') saveFlight(tripId, f.id, { number: f.number, date: f.date, checkedAt: Date.now() })
        else {
          // not configured, out of quota or a hiccup: back off instead of retrying on every change
          paused.current = Date.now() + (r.error === 'failed' ? 10 : 60) * 6e4
          return
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [flights, tripId])

  // Photos and coordinates for ideas that do not have them yet, looked up once and saved on the idea.
  useEffect(() => {
    if (!navigator.onLine) return
    const todo = ideas.filter((i) => !i.imageTried && i.category !== 'other' && !busy.current.has(i.id)).slice(0, 8)
    if (todo.length === 0) return
    let cancelled = false
    ;(async () => {
      for (const i of todo) {
        if (cancelled) return
        busy.current.add(i.id)
        try {
          const hit = await findArticle(i.title, i.city)
          editIdea(tripId, i.id, {
            imageTried: true,
            ...(hit?.imageUrl ? { imageUrl: hit.imageUrl } : {}),
            ...(i.lat === undefined && hit?.lat !== undefined ? { lat: hit.lat, lon: hit.lon } : {}),
          })
        } catch {
          busy.current.delete(i.id)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [ideas, tripId])

  useEffect(() => {
    if (!trip || trip.coverUrl || stops.length === 0 || coverTried.current || !navigator.onLine) return
    coverTried.current = true
    const first = [...stops].sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
    cityImage(first.city)
      .then((url) => (url ? updateDoc(doc(db, 'trips', tripId), { coverUrl: url }) : undefined))
      .catch(() => {})
  }, [trip, stops, tripId])

  const tripStart = trip?.startDate
  const tripEnd = trip?.endDate
  const tripTz = trip?.timezone
  const stopKey = stops.map((s) => `${s.city}|${s.startDate}|${s.endDate}`).join(',')
  useEffect(() => {
    if (!tripStart || !tripEnd || !tripTz || !navigator.onLine) return
    const today = todayIn(tripTz)
    const sorted = [...stops].sort((a, b) => a.startDate.localeCompare(b.startDate))
    const days = eachDay(tripStart, tripEnd)
    const byCity = new Map<string, string[]>()
    for (const d of days) {
      const city = stopForDay(sorted, d)?.city
      if (city) byCity.set(city, [...(byCity.get(city) ?? []), d])
    }
    let cancelled = false
    ;(async () => {
      for (const [city, ds] of byCity) {
        try {
          const w = await weatherForRange(city, ds[0], ds[ds.length - 1], today)
          if (!cancelled) setWeather((prev) => ({ ...prev, ...pick(w, ds) }))
        } catch {
          // weather is optional
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripStart, tripEnd, tripTz, stopKey])

  const value = useMemo<TripState | null>(() => {
    if (!trip) return null
    const dest = destination(trip)
    const sorted = [...stops].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate))
    const full = withStays(sorted)
    const cities = [...new Set([...sorted.map((s) => s.city), ...ideas.map((i) => i.city)].filter(Boolean))]
    const who = (id: string): Member => {
      const profile = profiles.find((p) => p.id === id)
      const saved = profile?.name
      // until someone has opened the trip with the profile feature, borrow their name from things they added
      const name = profile?.nick || saved || ideas.find((i) => i.addedBy === id)?.addedByName || entries.find((e) => e.authorId === id)?.authorName || 'Someone'
      return { id, name, saved: Boolean(saved), nick: profile?.nick }
    }
    const members = trip.memberIds.map(who)
    const seen = new Set<string>(trip.memberIds)
    const others = [...profiles.map((p) => p.id), ...expenses.flatMap((e) => [e.paidBy, ...e.split]), ...ideas.map((i) => i.addedBy), ...entries.map((e) => e.authorId)]
      .filter((id) => id && !seen.has(id) && seen.add(id))
      .map(who)
    return {
      trip,
      ideas,
      stops: sorted,
      stopsFull: full,
      staysOn: (day) => staysOn(full, day, full.find((s) => s.id === stopForDay(sorted, day)?.id)),
      // a ready-made "Tokyo → Osaka" suggestion is dropped once you have booked that trip yourself
      transfers: findTransfers(eachDay(trip.startDate, trip.endDate), (d) => stopForDay(sorted, d), flights).filter(
        (t) => !(t.kind === 'city' && trains.some((b) => b.date === t.date && (b.kind ?? 'train') !== 'taxi' && (sameName(b.from, t.from) || sameName(b.to, t.to)))),
      ),
      members: members,
      people: [...members, ...others],
      others,
      expenses,
      entries,
      packing,
      tips,
      trains,
      phrases,
      flights: [...flights].sort((a, b) => (a.depLocal ?? a.date).localeCompare(b.depLocal ?? b.date)),
      today: todayIn(trip.timezone),
      days: eachDay(trip.startDate, trip.endDate),
      cities,
      stopOn: (day) => stopForDay(sorted, day),
      cityOn: (day) => stopForDay(sorted, day)?.city ?? '',
      weatherOn: (day) => weather[day],
      ...dest,
      countryCode: dest.code,
      money: moneyFor(currencies(trip)),
    }
  }, [trip, ideas, stops, flights, weather, profiles, expenses, entries, packing, tips, trains, phrases])

  if (status === 'missing') {
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <div className="card w-full max-w-sm p-8 text-center">
          <h1 className="display text-2xl font-semibold">Trip not available</h1>
          <p className="mt-2 text-muted">It may not exist, you may not be a member, or it failed to save. Check the Firestore rules are deployed.</p>
          <Link to="/" className="btn btn-primary mt-6 w-full">
            Back to trips
          </Link>
        </div>
      </main>
    )
  }
  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-surface3 border-t-accent" />
      </div>
    )
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
