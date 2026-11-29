import { unmarked } from '../lib/photoDates'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addDays, diffDays, fmtDay, fmtLong, fmtRange } from '../lib/dates'
import { addIdea, createTrip } from '../lib/db'
import { recap } from '../lib/recap'
import { usePhotos } from '../lib/usePhotos'
import { viewUrl } from '../lib/photoStore'
import { DREAMS, bestMonths, nextWindow, visited, type Dream } from '../lib/dreams'
import { priority } from '../lib/constants'
import { TEMPLATES, type Template } from '../lib/templates'
import { toast } from '../lib/toast'
import DateField from './DateField'
import { checkTripDates, clean, isBlank, LIMITS, tripDateBounds } from '../lib/validate'
import Icon from './Icon'
import Sheet from './Sheet'
import type { Idea, Photo } from '../types'

// A different line for each trip, so it does not feel like a form letter.
const CONSOLATIONS = [
  'The best part of a trip is that it makes you start planning the next one.',
  'You are not coming home empty-handed. You are coming home with stories.',
  'It is not over, it is just loading the next one.',
  'The photos will make you smile for years. Go and look at one.',
  'Somewhere out there is the next place that will take your breath away.',
]
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)

const CHECKS = [
  { key: 'photos', label: 'Add any photos you have not uploaded yet', to: 'photos' },
  { key: 'money', label: 'Settle up the money', to: 'money' },
  { key: 'journal', label: 'Write a last journal entry while you still remember it', to: 'journal' },
  { key: 'recap', label: 'Send everyone the recap', to: 'recap' },
  { key: 'backup', label: 'Back the trip up', to: 'backup' },
]

function useChecked(tripId: string) {
  const store = `tabi.over.${tripId}`
  const [done, setDone] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(store) ?? '[]')
    } catch {
      return []
    }
  })
  const toggle = (k: string) =>
    setDone((d) => {
      const next = d.includes(k) ? d.filter((x) => x !== k) : [...d, k]
      try {
        localStorage.setItem(store, JSON.stringify(next))
      } catch {
        // a private window just forgets the ticks
      }
      return next
    })
  return { done, toggle }
}

// What the Today page shows once the last day has passed.
export default function TripOver() {
  const { trip, ideas, days, today, expenses, entries, cityOn, cities, money } = useTrip()
  const fmtHome = money.home
  const { photos } = usePhotos(trip.id)
  const [planning, setPlanning] = useState<Dream | boolean>(false)
  const { done, toggle } = useChecked(trip.id)
  const r = useMemo(() => recap({ days, today, ideas, expenses, photos, entries, cityOn, pair: money.pair }), [days, today, ideas, expenses, photos, entries, cityOn, money.pair])
  const left = useMemo(
    () => ideas.filter((i) => !i.done).sort((a, b) => priority(a.priority).rank - priority(b.priority).rank || b.createdAt - a.createdAt),
    [ideas],
  )
  const since = diffDays(trip.endDate, today)
  const line = CONSOLATIONS[hash(trip.id) % CONSOLATIONS.length]

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 lg:mx-0">
      <div className="hero relative overflow-hidden p-6 lg:p-8">
        <div className="text-xs font-semibold tracking-[0.16em] uppercase opacity-85">{since <= 1 ? 'Welcome home' : `${since} days ago`}</div>
        <h2 className="display mt-2 text-4xl leading-tight font-semibold lg:text-5xl">That is a wrap on {trip.name}</h2>
        <p className="mt-2 text-lg opacity-90">{fmtRange(trip.startDate, trip.endDate)}</p>
        <p className="mt-4 max-w-md text-base opacity-95">{line}</p>
        <button className="btn btn-primary mt-5 min-h-12" onClick={() => setPlanning(true)}>
          <Icon name="plus" className="h-5 w-5" /> Start planning the next one
        </button>
      </div>

      {photos.length > 0 && <Memory photos={photos} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat big={String(r.daysSoFar)} label={r.daysSoFar === 1 ? 'day' : 'days'} />
        <Stat big={String(r.cities.length)} label={r.cities.length === 1 ? 'city' : 'cities'} />
        <Stat big={String(r.placesDone)} label={r.placesDone === 1 ? 'place done' : 'places done'} />
        {r.hopKm >= 1 && <Stat big={`${Math.round(r.hopKm)} km`} label="between stops" />}
        {r.photos > 0 && <Stat big={String(r.photos)} label="photos" />}
        {expenses.length > 0 && <Stat big={fmtHome(r.spendHome)} label="spent" />}
      </div>
      {r.busiest && (
        <p className="px-1 text-muted">
          Your biggest day was {fmtDay(r.busiest.day)}, with {r.busiest.n} {r.busiest.n === 1 ? 'place' : 'places'} ticked off.
          {r.topPhotoCategory ? ` Most of your photos were ${r.topPhotoCategory[0].toLowerCase()}.` : ''}
        </p>
      )}
      <Link className="btn self-start" to={`/t/${trip.id}/recap`}>
        <Icon name="sparkle" className="h-5 w-5" /> See the full recap
      </Link>

      <Awards photos={photos} r={r} />

      {left.length > 0 && (
        <section className="card flex flex-col gap-3 p-5">
          <div>
            <h3 className="display text-xl font-semibold">Still on the list</h3>
            <p className="text-sm text-muted">
              {left.length} {left.length === 1 ? 'thing' : 'things'} you saved but never got to. That is the start of the next trip.
            </p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {left.slice(0, 6).map((i) => (
              <li key={i.id} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{i.title}</span>
                <span className="shrink-0 text-xs text-muted">{i.city}</span>
              </li>
            ))}
            {left.length > 6 && <li className="text-sm text-muted">and {left.length - 6} more</li>}
          </ul>
        </section>
      )}

      <Dreams cities={cities} onPick={setPlanning} />

      <section className="card flex flex-col gap-1 p-5">
        <h3 className="display text-xl font-semibold">Back home</h3>
        <p className="mb-2 text-sm text-muted">A few loose ends while it is fresh.</p>
        {CHECKS.map((c) => (
          <div key={c.key} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--accent)]" checked={done.includes(c.key)} onChange={() => toggle(c.key)} aria-label={c.label} />
            <Link to={`/t/${trip.id}/${c.to}`} className={`min-w-0 flex-1 ${done.includes(c.key) ? 'text-muted line-through' : ''}`}>
              {c.label}
            </Link>
          </div>
        ))}
      </section>

      {planning && <NextTrip left={left} dream={typeof planning === 'object' ? planning : undefined} onClose={() => setPlanning(false)} />}
    </div>
  )
}

const Stat = ({ big, label }: { big: string; label: string }) => (
  <div className="card p-4">
    <div className="display text-3xl leading-none font-semibold">{big}</div>
    <div className="mt-1.5 text-sm text-muted">{label}</div>
  </div>
)

// One photo from the trip, with a button for another. The cure for the post-trip slump.
function Memory({ photos }: { photos: Photo[] }) {
  const { trip } = useTrip()
  const [i, setI] = useState(() => Math.floor(Math.random() * photos.length))
  const p = photos[i % photos.length]
  const [url, setUrl] = useState<{ id: string; src: string } | null>(null)

  useEffect(() => {
    let live = true
    viewUrl(trip.id, p).then((src) => live && setUrl({ id: p.id, src }), () => {})
    return () => {
      live = false
    }
  }, [p, trip.id])

  const another = () => setI((n) => (photos.length > 1 ? (n + 1 + Math.floor(Math.random() * (photos.length - 1))) % photos.length : n))

  return (
    <section className="card overflow-hidden">
      <div className="relative aspect-[4/3] bg-surface2">
        <img key={p.id} src={url?.id === p.id ? url.src : p.thumb || undefined} alt={p.caption} className="h-full w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 text-white">
          <div className="text-xs font-semibold tracking-[0.14em] uppercase opacity-80">Remember this</div>
          <div className="mt-0.5 font-semibold">{p.caption || [p.place, p.city].filter(Boolean).join(', ') || (unmarked(p, trip) ? 'A photo from the trip' : fmtLong(p.day))}</div>
          {!unmarked(p, trip) && <div className="text-sm opacity-80">{fmtLong(p.day)}</div>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 p-3">
        <Link className="text-sm underline" to={`/t/${trip.id}/photos`}>
          All {photos.length.toLocaleString()} photos
        </Link>
        <button className="btn btn-sm" onClick={another}>
          <Icon name="swap" className="h-4 w-4" /> Another memory
        </button>
      </div>
    </section>
  )
}


const hourIn = (ms: number, tz: string) => {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ms))
  return Number(parts.find((p) => p.type === 'hour')?.value) % 24 + Number(parts.find((p) => p.type === 'minute')?.value) / 60
}
const clock = (h: number) => `${Math.floor(h) % 12 || 12}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`

// Light-hearted superlatives, worked out from what you actually logged. Only the ones the data supports are shown.
function Awards({ photos: all, r }: { photos: Photo[]; r: ReturnType<typeof recap> }) {
  const { trip, expenses, money } = useTrip()
  const fmtHome = money.home
  const homeOf = money.homeOf
  // photos whose camera date was wrong say nothing about when things happened, so the date-based awards skip them
  const photos = useMemo(() => all.filter((p) => !unmarked(p, trip)), [all, trip])
  const list = useMemo(() => {
    const out: { emoji: string; title: string; text: string }[] = []
    const most = (key: (p: Photo) => string) => {
      const m = new Map<string, number>()
      for (const p of photos) if (key(p)) m.set(key(p), (m.get(key(p)) ?? 0) + 1)
      return [...m].sort((a, b) => b[1] - a[1])[0]
    }
    if (r.busiest) out.push({ emoji: '🏃', title: 'Biggest day', text: `${fmtDay(r.busiest.day)}, ${r.busiest.n} places in one day` })
    const city = most((p) => p.city)
    if (city && photos.length >= 6) out.push({ emoji: '📸', title: 'Most photographed', text: `${city[0]}, ${city[1]} photos` })
    const day = most((p) => p.day)
    if (day && photos.length >= 6) out.push({ emoji: '🌟', title: 'Can not stop shooting', text: `${fmtDay(day[0])}, ${day[1]} photos in a day` })
    // the dearest meal, rather than the dearest anything, which is nearly always the hotel and repeats the money award below
    const meal = expenses.filter((e) => e.kind === 'food').sort((a, b) => homeOf(b) - homeOf(a))[0]
    if (meal) out.push({ emoji: '🍣', title: 'Priciest meal', text: `${meal.title}, ${fmtHome(homeOf(meal))}` })
    if (photos.length >= 8) {
      const byTime = [...photos].sort((a, b) => hourIn(a.takenAt, trip.timezone) - hourIn(b.takenAt, trip.timezone))
      const early = byTime.find((p) => hourIn(p.takenAt, trip.timezone) >= 4)
      const late = [...byTime].reverse().find((p) => hourIn(p.takenAt, trip.timezone) >= 20 || hourIn(p.takenAt, trip.timezone) < 4)
      if (early && hourIn(early.takenAt, trip.timezone) < 8) out.push({ emoji: '🌅', title: 'Early bird', text: `A photo at ${clock(hourIn(early.takenAt, trip.timezone))}${early.city ? ` in ${early.city}` : ''}` })
      if (late) {
        const h = hourIn(late.takenAt, trip.timezone)
        out.push({ emoji: '🦉', title: 'Night owl', text: `A photo at ${clock(h)}${late.city ? ` in ${late.city}` : ''}` })
      }
    }
    if (r.photosBy.length > 1) out.push({ emoji: '🎞️', title: 'Official photographer', text: `${r.photosBy[0][0]}, ${r.photosBy[0][1]} photos` })
    if (r.topSpend) out.push({ emoji: r.topSpend.icon, title: 'Where the money went', text: `${r.topSpend.label}, ${fmtHome(r.topSpend.fmtHome)}` })
    return out
  }, [photos, r, trip.timezone, expenses, fmtHome, homeOf])
  if (list.length < 2) return null
  return (
    <section>
      <h3 className="display mb-3 px-1 text-xl font-semibold">The awards</h3>
      <div className="grid grid-cols-2 gap-3">
        {list.map((a) => (
          <div key={a.title} className="card p-4">
            <div className="text-2xl">{a.emoji}</div>
            <div className="mt-1.5 text-sm font-semibold">{a.title}</div>
            <div className="text-sm text-muted">{a.text}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

// Ideas for where to go next. Places you have already been are left out.
function Dreams({ cities, onPick }: { cities: string[]; onPick: (d: Dream) => void }) {
  const fresh = useMemo(() => DREAMS.filter((d) => !visited(d, cities)), [cities])
  const [group, setGroup] = useState<'japan' | 'beyond'>('japan')
  const shown = fresh.filter((d) => d.region === group)
  if (!fresh.length) return null
  return (
    <section>
      <div className="mb-3 flex items-center gap-2 px-1">
        <h3 className="display flex-1 text-xl font-semibold">Where to next?</h3>
        <button className="btn btn-sm" onClick={() => onPick(fresh[Math.floor(Math.random() * fresh.length)])}>
          🎲 Surprise us
        </button>
      </div>
      <div className="mb-3 flex gap-2">
        <button className="chip" data-on={group === 'japan'} onClick={() => setGroup('japan')}>
          More of Japan
        </button>
        <button className="chip" data-on={group === 'beyond'} onClick={() => setGroup('beyond')}>
          Further afield
        </button>
      </div>
      <div className="scroll-x">
        {shown.map((d) => (
          <button key={d.id} className="card flex w-56 shrink-0 flex-col gap-1 p-4 text-left" onClick={() => onPick(d)}>
            <span className="text-3xl">{d.emoji}</span>
            <span className="mt-1 font-semibold">{d.name}</span>
            <span className="text-sm text-muted">{d.blurb}</span>
            <span className="mt-2 text-xs text-muted">
              Best in {bestMonths(d.best)} · about {d.days} days
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

const keep = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

// Name it, pick dates, and the ideas you never got to come along.
function NextTrip({ left, dream, onClose }: { left: Idea[]; dream?: Dream; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, today, days, expenses, money } = useTrip()
  const fmtHome = money.home
  const homeOf = money.homeOf
  const nav = useNavigate()
  const first = dream ? nextWindow(dream.best, today) : ''
  const [name, setName] = useState(dream?.name ?? '')
  const [start, setStart] = useState(first)
  const [end, setEnd] = useState(dream ? addDays(first, dream.days - 1) : '')
  const [template, setTemplate] = useState<Template | null>(null)
  const [bring, setBring] = useState(left.length > 0)
  const [tz, setTz] = useState(dream?.timezone ?? trip.timezone)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [trip.timezone]
  const sleeps = start ? diffDays(today, start) : 0

  // A rough budget from what this trip actually cost, and what to put away each month to afford it.
  const spent = expenses.reduce((n, e) => n + homeOf(e), 0)
  const nights = start && end && end >= start ? diffDays(start, end) + 1 : 0
  const guess = nights && days.length && spent > 0 ? Math.round(((spent / days.length) * nights) / 50) * 50 : 0
  const months = Math.max(1, Math.round(sleeps / 30.4))

  const pickTemplate = (t: Template | null) => {
    setTemplate(t)
    if (t && !name.trim()) setName(t.name)
    if (t && start) setEnd(addDays(start, t.days - 1))
  }
  const pickStart = (v: string) => {
    setStart(v)
    if (template) setEnd(addDays(v, template.days - 1))
    else if (!end || end < v) setEnd(v)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (isBlank(name)) return setError('Give the next trip a name, even a silly one. You can change it.')
    if (!start || !end) return setError('Pick roughly when. Dates can move later.')
    const problem = checkTripDates(start, end, undefined, { isNew: true })
    if (problem) return setError(problem)
    setError('')
    setBusy(true)
    try {
      const { id, committed } = createTrip(user!, { name: clean(name, LIMITS.tripName), startDate: start, endDate: end, timezone: tz }, template ?? undefined)
      // online: wait for the server so a refusal is shown here; offline it saves locally and syncs later
      if (navigator.onLine) await Promise.race([committed, new Promise((r) => setTimeout(r, 8000))])
      committed.catch(() => {})
      if (bring) {
        for (const i of left) {
          addIdea(id, user!, keep({ title: i.title, city: i.city, category: i.category, priority: i.priority, placeName: i.placeName, mapsUrl: i.mapsUrl, notes: i.notes, link: i.link, lat: i.lat, lon: i.lon, imageUrl: i.imageUrl }))
        }
      }
      toast(bring && left.length ? `Next trip started, with ${left.length} ideas carried over. Invite the crew from People.` : 'Next trip started. Invite the crew from People.')
      nav(`/t/${id}`)
    } catch (err) {
      const code = (err as { code?: string }).code
      setError(code === 'permission-denied' ? "That trip didn't save. Check the name and dates, then try again." : `Could not create the trip${code ? ` (${code})` : ''}. Try again.`)
      setBusy(false)
    }
  }

  return (
    <Sheet title="The next one" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <p className="text-muted">Everything you did not get to comes along. Nothing here is binding, it is just somewhere to put the dreaming.</p>
        <div>
          <span className="label">What shall we call it?</span>
          <input className="input" maxLength={LIMITS.tripName} placeholder="e.g. Kyushu, Round Two" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <DateField label="Roughly from" value={start} onChange={pickStart} min={today} max={tripDateBounds().max} />
          <DateField label="To" value={end} onChange={setEnd} min={start || today} max={tripDateBounds().max} start={start} />
        </div>
        {sleeps > 0 && (
          <p className="rounded-2xl bg-surface2 px-4 py-3 text-sm font-medium">
            ⏳ {sleeps.toLocaleString()} {sleeps === 1 ? 'sleep' : 'sleeps'} to go. That is not long at all.
          </p>
        )}
        {guess > 0 && sleeps > 0 && (
          <div className="rounded-2xl border border-line p-4 text-sm">
            <div className="font-semibold">Rough budget: about {fmtHome(guess)}</div>
            <p className="mt-1 text-muted">
              {trip.name} cost {fmtHome(spent)} over {days.length} days ({fmtHome(spent / days.length)} a day) from what was logged in Money. For {nights} days that is the figure above, before flights if you did not log them.
            </p>
            <p className="mt-2">
              Put away about <span className="font-semibold">{fmtHome(Math.ceil(guess / months / 5) * 5)} a month</span> for {months} {months === 1 ? 'month' : 'months'} and it is paid for.
            </p>
          </div>
        )}
        <div>
          <span className="label">Need a head start? (optional)</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip" data-on={!template} onClick={() => pickTemplate(null)}>
              Start blank
            </button>
            {TEMPLATES.map((t) => (
              <button type="button" key={t.id} className="chip" data-on={template?.id === t.id} onClick={() => pickTemplate(t)}>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
          {template && <p className="mt-2 text-xs text-muted">{template.blurb}</p>}
        </div>
        <div>
          <span className="label">Time zone of the destination</span>
          <select className="input" value={tz} onChange={(e) => setTz(e.target.value)}>
            {zones.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </div>
        {left.length > 0 && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={bring} onChange={(e) => setBring(e.target.checked)} />
            <span>
              Bring the {left.length} {left.length === 1 ? 'idea' : 'ideas'} we never got to
            </span>
          </label>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button className="btn btn-primary min-h-12" disabled={busy}>
          {busy ? 'Setting it up…' : 'Start the next trip'}
        </button>
      </form>
    </Sheet>
  )
}
