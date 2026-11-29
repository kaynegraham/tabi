import { Suspense, useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { geocodeCity, distanceKm, fmtDistance, type Coords } from '../lib/geo'
import { searchAround, type Around } from '../lib/places'
import { sunTimes, type Sun } from '../lib/sun'
import { useRate } from '../lib/fx'
import { fmtDay } from '../lib/dates'
import { flag, type Country } from '../destinations/countries'
import type { NearbyKind } from '../destinations/types'
import Icon from '../components/Icon'

const NEARBY: NearbyKind[] = [
  { label: 'ATM', icon: '🏧', q: 'atm', tag: 'amenity:atm' },
  { label: 'Pharmacy', icon: '💊', q: 'pharmacy', tag: 'amenity:pharmacy' },
  { label: 'Supermarket', icon: '🛒', q: 'supermarket', tag: 'shop:supermarket' },
  { label: 'Convenience store', icon: '🏪', q: 'convenience', tag: 'shop:convenience' },
  { label: 'Cafe', icon: '☕', q: 'cafe', tag: 'amenity:cafe' },
  { label: 'Toilets', icon: '🚻', q: 'toilets', tag: 'amenity:toilets' },
]

export default function Handy() {
  const { trip, today, days, cityOn, cities, pack, country } = useTrip()
  const [city, setCity] = useState(cityOn(today) || cities[0] || '')
  const [at, setAt] = useState<Coords | null>(null)

  useEffect(() => {
    if (!city) return
    const ac = new AbortController()
    geocodeCity(city, ac.signal).then(setAt, () => {})
    return () => ac.abort()
  }, [city])

  const when = days.includes(today) ? today : days[0] ?? trip.startDate

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:mx-0">
      <p className="flex items-start gap-3 text-muted">
        <span className="text-2xl leading-none" aria-hidden>
          {country ? flag(country.code) : '🧭'}
        </span>
        {pack?.handyBlurb ?? 'Local time, sunset, money, plugs, emergency numbers and what is nearby.'}
      </p>

      {cities.length > 0 && (
        <div className="scroll-x">
          {cities.map((c) => (
            <button key={c} className="chip" data-on={city === c} onClick={() => setCity(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      <HomeTime tz={trip.timezone} />
      <Facts />
      <SunCard city={city} date={when} />
      {pack?.handySections?.map((Section, i) => (
        <Suspense key={i} fallback={<div className="card h-32 animate-pulse" />}>
          <Section city={city} at={at} />
        </Suspense>
      ))}
      <Nearby at={at} kinds={pack?.nearby ?? NEARBY} />
    </div>
  )
}

function Facts() {
  const { countries } = useTrip()
  if (!countries.length) {
    return (
      <section className="card p-4 text-sm text-muted">
        Tabi does not have country facts for this trip yet. Set the destination when you edit the trip, or check plugs, emergency numbers and tipping locally.
      </section>
    )
  }
  return (
    <>
      {countries.map((c, i) => (
        <CountryFacts key={c.code} country={c} main={i === 0} />
      ))}
    </>
  )
}

function CountryFacts({ country, main }: { country: Country; main: boolean }) {
  const { money } = useTrip()
  const fx = useRate(money.pair)
  const cash = main
    ? money.pair.local === money.pair.home
      ? money.pair.local
      : `${money.pair.local}${fx.known ? ` · ${money.local(fx.rate)} per ${money.home(1)}` : ''}`
    : country.currency
  const rows: [string, string, string][] = [
    ['🚨', 'Emergency', country.emergency],
    ['💱', 'Money', cash],
    ['🔌', 'Plugs', `Type ${country.plugs} · ${country.volts}V`],
    ['🚗', 'Driving', `On the ${country.drive}`],
    ['🗣️', 'Language', country.language],
    ['🙏', 'Tipping', country.tipping],
  ]
  return (
    <section className="card p-4">
      <h2 className="mb-3 font-semibold">
        <span aria-hidden>{flag(country.code)}</span> Good to know in {country.name}
      </h2>
      <dl className="grid gap-2 sm:grid-cols-2">
        {rows.map(([icon, label, value]) => (
          <div key={label} className="rounded-2xl bg-surface2 px-3 py-2">
            <dt className="text-xs text-muted">
              <span aria-hidden>{icon}</span> {label}
            </dt>
            <dd className="font-medium">
              {label === 'Emergency' ? (
                <a className="underline underline-offset-2" href={`tel:${country.emergency.match(/\d+/)?.[0] ?? ''}`}>
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">General guidance that can change. Check anything important locally.</p>
    </section>
  )
}

function homeZone(tripZone: string): string | null {
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone
  try {
    if (device && device !== tripZone) {
      localStorage.setItem('tabi-home-tz', device)
      return device
    }
    return localStorage.getItem('tabi-home-tz')
  } catch {
    return device !== tripZone ? device : null
  }
}

function HomeTime({ tz }: { tz: string }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(t)
  }, [])
  const home = homeZone(tz)
  const fmt = (zone: string) => new Date(now).toLocaleTimeString('en-AU', { timeZone: zone, hour: 'numeric', minute: '2-digit', weekday: 'short' })
  return (
    <section className="grid grid-cols-2 gap-3">
      <div className="card p-4">
        <div className="text-xs text-muted">There</div>
        <div className="display text-2xl font-semibold">{fmt(tz)}</div>
      </div>
      {home && (
        <div className="card p-4">
          <div className="text-xs text-muted">Home ({home.split('/').pop()?.replace(/_/g, ' ')})</div>
          <div className="display text-2xl font-semibold">{fmt(home)}</div>
        </div>
      )}
    </section>
  )
}

function SunCard({ city, date }: { city: string; date: string }) {
  const [sun, setSun] = useState<Sun | null | undefined>()
  useEffect(() => {
    if (!city) return
    setSun(undefined)
    const ac = new AbortController()
    sunTimes(city, date, ac.signal).then(setSun, () => setSun(null))
    return () => ac.abort()
  }, [city, date])
  return (
    <section className="card p-4">
      <h2 className="mb-3 font-semibold">🌇 Light in {city || 'your city'} · {fmtDay(date)}</h2>
      {sun === undefined && <p className="text-sm text-muted">Loading…</p>}
      {sun === null && <p className="text-sm text-muted">Could not load sun times.</p>}
      {sun && (
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Cell label="Sunrise" value={sun.sunrise} />
          <Cell label="Golden hour from" value={sun.goldenStart} />
          <Cell label="Sunset" value={sun.sunset} />
          <Cell label="Blue hour ends" value={sun.blueEnd} />
        </div>
      )}
    </section>
  )
}

const Cell = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl bg-surface2 px-3 py-2">
    <div className="text-xs text-muted">{label}</div>
    <div className="display text-xl font-semibold">{value}</div>
  </div>
)

function Nearby({ at, kinds }: { at: Coords | null; kinds: NearbyKind[] }) {
  const [here, setHere] = useState<Coords | null>(null)
  const [busy, setBusy] = useState('')
  const [found, setFound] = useState<{ label: string; items: (Around & { km: number })[] } | null>(null)
  const [error, setError] = useState('')
  const origin = here ?? at

  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      (p) => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => setError('Could not get your location. Showing near the city centre instead.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )

  const look = async (n: NearbyKind) => {
    if (!origin) return
    setBusy(n.label)
    setError('')
    try {
      const res = await searchAround(n.q, origin, { tag: n.tag })
      const items = res.map((r) => ({ ...r, km: distanceKm(origin, r) })).sort((a, b) => a.km - b.km).slice(0, 6)
      setFound({ label: n.label, items })
      if (items.length === 0) setError(`No ${n.label} found nearby.`)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">📍 Nearest essentials</h2>
        <button className="btn btn-sm" onClick={locate}>
          <Icon name="pin" className="h-4 w-4" /> {here ? 'Located' : 'Use my location'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {kinds.map((n) => (
          <button key={n.label} className="chip" data-on={found?.label === n.label} disabled={!origin || Boolean(busy)} onClick={() => look(n)}>
            {n.icon} {busy === n.label ? '…' : n.label}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 text-sm text-muted">{error}</p>}
      {found && found.items.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {found.items.map((r) => (
            <a key={r.key} className="flex items-center gap-3 rounded-2xl border border-line bg-surface2 px-3 py-2 active:bg-surface3" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}&travelmode=walking`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block truncate text-xs text-muted">{r.address || r.kind}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold text-accent">{fmtDistance(r.km)}</span>
            </a>
          ))}
        </div>
      )}
      <p className="mt-3 text-xs text-muted">Map data from OpenStreetMap, so a few places can be missing.</p>
    </section>
  )
}
