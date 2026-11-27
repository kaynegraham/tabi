import { useEffect, useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { geocodeCity, distanceKm, fmtDistance, type Coords } from '../lib/geo'
import { searchAround, type Around } from '../lib/places'
import { SHINDO, TAX_FREE_MIN, preTax, quakeDistance, recentQuakes, sunTimes, taxFreeRefund, type Quake, type Sun } from '../lib/japan'
import { yen } from '../lib/money'
import { fmtDay } from '../lib/dates'
import Icon from '../components/Icon'

const NEARBY: { label: string; icon: string; q: string; tag: string }[] = [
  { label: '7-Eleven (ATM)', icon: '🏧', q: '7-Eleven', tag: 'shop:convenience' },
  { label: 'Lawson', icon: '🏪', q: 'Lawson', tag: 'shop:convenience' },
  { label: 'FamilyMart', icon: '🏪', q: 'FamilyMart', tag: 'shop:convenience' },
  { label: 'Don Quijote', icon: '🛍️', q: 'Don Quijote', tag: 'shop' },
  { label: 'Drugstore', icon: '💊', q: 'Matsumoto Kiyoshi', tag: 'shop,amenity:pharmacy' },
  { label: 'Daiso', icon: '🧺', q: 'Daiso', tag: 'shop' },
  { label: 'Supermarket', icon: '🛒', q: 'supermarket', tag: 'shop:supermarket' },
  { label: 'Onsen', icon: '♨️', q: 'onsen', tag: '' },
]

export default function Japan() {
  const { trip, today, days, cityOn, cities, expenses } = useTrip()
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
      <div className="card flex items-center gap-3 p-4">
        <span className="text-3xl">🗾</span>
        <div className="min-w-0 flex-1">
          <h2 className="display text-xl font-semibold">Japan toolkit</h2>
          <p className="text-sm text-muted">Live quakes, sunset times, tax-free shopping and the nearest konbini.</p>
        </div>
      </div>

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
      <SunCard city={city} date={when} />
      <Quakes at={at} city={city} />
      <TaxFree expenses={expenses.filter((e) => e.kind === 'shopping' && e.currency === 'JPY')} />
      <Nearby at={at} />
    </div>
  )
}

// Phones switch time zone on landing, so the home zone is remembered from a time the device was not in the trip's zone.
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
      <h3 className="mb-3 font-semibold">🌇 Light in {city || 'your city'} · {fmtDay(date)}</h3>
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
      {sun && <p className="mt-3 text-xs text-muted">Sun sets early in Japan in November. Plan outdoor sights and views for the afternoon.</p>}
    </section>
  )
}

const Cell = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl bg-surface2 px-3 py-2">
    <div className="text-xs text-muted">{label}</div>
    <div className="display text-xl font-semibold">{value}</div>
  </div>
)

function Quakes({ at, city }: { at: Coords | null; city: string }) {
  const [quakes, setQuakes] = useState<Quake[] | null | undefined>()
  useEffect(() => {
    const ac = new AbortController()
    recentQuakes(ac.signal).then(setQuakes, () => setQuakes(null))
    return () => ac.abort()
  }, [])
  const shown = useMemo(() => {
    if (!quakes) return []
    return quakes
      .map((q) => ({ q, km: at ? quakeDistance(q, at) : null }))
      .filter((x) => x.q.scale >= 30 || (x.km !== null && x.km < 300))
      .slice(0, 8)
  }, [quakes, at])
  return (
    <section className="card p-4">
      <h3 className="mb-1 font-semibold">🌐 Recent earthquakes</h3>
      <p className="mb-3 text-xs text-muted">Live from the Japan Meteorological Agency. Shows shindo 3 and up, or anything within 300 km of {city || 'you'}.</p>
      {quakes === undefined && <p className="text-sm text-muted">Loading…</p>}
      {quakes === null && <p className="text-sm text-muted">The quake feed could not be reached (offline?).</p>}
      {quakes && shown.length === 0 && <p className="text-sm text-muted">Nothing notable lately. All quiet.</p>}
      <div className="flex flex-col gap-2">
        {shown.map(({ q, km }) => (
          <div key={q.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${q.scale >= 50 || q.tsunami ? 'border-red-500/50 bg-red-500/10' : 'border-line bg-surface2'}`}>
            <span className="display flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface3 text-lg font-bold">{SHINDO[q.scale] ?? q.scale}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                M{q.magnitude.toFixed(1)} · {q.place}
              </span>
              <span className="block text-xs text-muted">
                {q.time.replace('T', ' ')} JST · {q.depth} km deep{km !== null && ` · ${fmtDistance(km)} from ${city}`}
                {q.tsunami && ' · tsunami warning'}
              </span>
            </span>
          </div>
        ))}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium text-accent">What to do in a quake</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>Drop, cover and hold on under a sturdy table. Stay away from windows and shelves.</li>
          <li>Do not run outside. Turn off any stove. Open a door if you can.</li>
          <li>On the coast, move to high ground at once after a strong shake. Do not wait for a siren.</li>
          <li>Phones sound a loud alert before the shaking. The trains stop automatically, and staff will guide you.</li>
          <li>Emergency: 110 police, 119 fire and ambulance. Japan Visitor Hotline: 050-3816-2787.</li>
        </ul>
      </details>
    </section>
  )
}

function TaxFree({ expenses }: { expenses: { id: string; title: string; amount: number }[] }) {
  const [text, setText] = useState('')
  const n = Number(text.replace(/,/g, ''))
  const eligible = expenses.filter((e) => preTax(e.amount) >= TAX_FREE_MIN)
  const refund = eligible.reduce((s, e) => s + taxFreeRefund(e.amount), 0)
  return (
    <section className="card p-4">
      <h3 className="mb-1 font-semibold">🛍️ Tax-free shopping</h3>
      <p className="mb-3 text-xs text-muted">Spend ¥5,000 or more before tax in one shop, show your passport, and keep the goods sealed until you leave Japan. You skip the 10 percent tax.</p>
      <input className="input" inputMode="numeric" placeholder="Price on the tag, with tax (¥)" value={text} onChange={(e) => setText(e.target.value)} />
      {n > 0 && (
        <p className="mt-2 text-sm">
          {preTax(n) >= TAX_FREE_MIN ? (
            <>
              <span className="font-semibold text-accent">Tax-free eligible.</span> You pay about {yen(preTax(n))} and save {yen(taxFreeRefund(n))}.
            </>
          ) : (
            <>Not eligible yet. Add about {yen(Math.ceil(TAX_FREE_MIN * 1.1 - n))} more in the same shop.</>
          )}
        </p>
      )}
      {expenses.length > 0 && (
        <div className="mt-4 border-t border-line pt-3 text-sm">
          <div className="font-medium">From your logged shopping</div>
          {eligible.length === 0 ? <p className="text-muted">None of your shopping spends reach ¥5,000 in one shop yet.</p> : (
            <>
              <ul className="mt-1 space-y-0.5 text-muted">
                {eligible.map((e) => (
                  <li key={e.id}>
                    {e.title} · {yen(e.amount)} · saves {yen(taxFreeRefund(e.amount))}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-semibold">Possible tax saved: {yen(refund)}</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function Nearby({ at }: { at: Coords | null }) {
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

  const look = async (n: (typeof NEARBY)[number]) => {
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
        <h3 className="font-semibold">📍 Nearest essentials</h3>
        <button className="btn btn-sm" onClick={locate}>
          <Icon name="pin" className="h-4 w-4" /> {here ? 'Located' : 'Use my location'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {NEARBY.map((n) => (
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
      <p className="mt-3 text-xs text-muted">Map data from OpenStreetMap, so a few places can be missing. 7-Eleven ATMs take most foreign cards.</p>
    </section>
  )
}
