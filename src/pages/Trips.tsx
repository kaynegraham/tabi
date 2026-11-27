import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../store'
import { displayName, useAuth } from '../auth'
import { createTrip } from '../lib/db'
import { TEMPLATES, type Template } from '../lib/templates'
import { addDays, diffDays, fmtRange, todayIn } from '../lib/dates'
import Sheet from '../components/Sheet'
import DateField from '../components/DateField'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import Avatar from '../components/Avatar'
import { deleteAccount } from '../lib/account'
import Season, { currentSeason, seasonOn, setSeason } from '../components/Season'
import { toast } from '../lib/toast'
import { COUNTRIES, CURRENCIES, country, flag, homeCountry } from '../destinations/countries'

const COUNTRIES_BY_NAME = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name))
import type { Trip } from '../types'

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 11)

function status(t: Trip) {
  const today = todayIn(t.timezone)
  const until = diffDays(today, t.startDate)
  const total = diffDays(t.startDate, t.endDate) + 1
  if (until > 0) return { label: until === 1 ? 'Tomorrow' : `In ${until} days`, live: false }
  if (diffDays(t.endDate, today) > 0) return { label: 'Finished', live: false }
  return { label: `Day ${diffDays(t.startDate, today) + 1} of ${total}`, live: true }
}

export default function Trips() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [account, setAccount] = useState(false)

  useEffect(() => {
    const q = user!.isAnonymous ? query(collection(db, 'trips'), where('demo', '==', true)) : query(collection(db, 'trips'), where('memberIds', 'array-contains', user!.uid))
    return onSnapshot(
      q,
      (snap) => {
        setLoadError('')
        setTrips(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Trip).sort((a, b) => a.startDate.localeCompare(b.startDate)))
      },
      (e) => {
        // still show the screen, so a trip can be created and the reason is visible
        setLoadError(e.code === 'permission-denied' ? 'Your trips could not be loaded: Firestore refused the request. Check the security rules are published.' : `Your trips could not be loaded (${e.code}).`)
        setTrips((cur) => cur ?? [])
      },
    )
  }, [user])

  const toggleTheme = () => {
    const light = document.documentElement.classList.toggle('light')
    try {
      localStorage.setItem('tabi:theme', light ? 'light' : 'dark')
    } catch {
      // storage unavailable
    }
  }

  const name = displayName(user!)

  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-5 pb-16 pt-[calc(1rem+env(safe-area-inset-top))] lg:px-10">
      <header className="flex items-center justify-between py-3 lg:py-6">
        <div className="flex items-center gap-3">
          <Logo size={38} />
          <span className="display text-2xl font-semibold">Tabi</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-icon btn-sm" onClick={toggleTheme} aria-label="Toggle theme">
            <Icon name="moon" className="h-4 w-4" />
          </button>
          <button className="btn btn-sm gap-2 pl-1.5" onClick={() => setAccount(true)} aria-label="Account">
            <Avatar name={name} size={26} />
            <span className="hidden sm:inline">Account</span>
          </button>
        </div>
      </header>

      <section className="mt-6 mb-8 lg:mt-12 lg:mb-10">
        <p className="text-muted">G'day, {name.split(' ')[0]}</p>
        <h1 className="display text-4xl font-semibold lg:text-6xl">{user!.isAnonymous ? 'Example trips' : 'Your trips'}</h1>
      </section>

      {trips === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1].map((i) => (
            <div key={i} className="card h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((t) => {
            const s = status(t)
            const h = hue(t.name)
            return (
              <Link key={t.id} to={`/t/${t.id}`} className="card group overflow-hidden transition active:scale-[0.98] lg:hover:-translate-y-1">
                <div
                  className={`relative p-4 ${t.coverUrl ? 'h-36' : 'h-24'}`}
                  style={
                    t.coverUrl
                      ? { background: `linear-gradient(to top, rgba(0,0,0,.55), rgba(0,0,0,.05) 60%), url(${t.coverUrl}) center / cover` }
                      : { background: `linear-gradient(135deg, hsl(${h} 70% 48%), hsl(${(h + 45) % 360} 80% 42%))` }
                  }
                >
                  <span className={`inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 text-xs font-semibold text-white backdrop-blur ${s.live ? 'ring-1 ring-white/60' : ''}`}>
                    {s.live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
                    {s.label}
                  </span>
                </div>
                <div className="p-4">
                  <h2 className="display text-2xl font-semibold">{t.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {fmtRange(t.startDate, t.endDate)} · {t.memberIds.length} {t.memberIds.length === 1 ? 'person' : 'people'}
                  </p>
                </div>
              </Link>
            )
          })}

          {!user!.isAnonymous && (
            <button
              className="card flex min-h-44 flex-col items-center justify-center gap-2 border-dashed text-muted transition active:scale-[0.98] lg:hover:text-fg"
              onClick={() => setCreating(true)}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface2">
                <Icon name="plus" />
              </span>
              <span className="font-medium">New trip</span>
            </button>
          )}
        </div>
      )}

      {loadError && <p className="mt-6 rounded-2xl border border-line bg-surface2 p-4 text-sm text-accent">{loadError}</p>}

      {trips?.length === 0 && !loadError && (
        <p className="mt-6 text-muted">Nothing planned yet. Create a trip, or open an invite link from a mate.</p>
      )}

      <footer className="mt-16 flex flex-col items-center gap-2 text-center text-xs text-muted">
        <span>旅 tabi: journey</span>
        <span>
          <Link className="underline" to="/privacy">Privacy</Link> · <Link className="underline" to="/terms">Terms</Link>
        </span>
      </footer>

      <Season />
      {account && <AccountSheet trips={trips ?? []} onClose={() => setAccount(false)} />}
      {creating && <NewTripSheet onClose={() => setCreating(false)} onCreate={async (t, template) => {
          const { id, committed } = createTrip(user!, t, template)
          // online: wait for the server so a refusal is shown here; offline it saves locally and syncs later
          if (navigator.onLine) await Promise.race([committed, new Promise((r) => setTimeout(r, 8000))])
          else committed.catch(() => {})
          committed.catch(() => {})
          nav(`/t/${id}`)
        }} />}
    </div>
  )
}

function NewTripSheet({ onClose, onCreate }: { onClose: () => void; onCreate: (t: Parameters<typeof createTrip>[1], template?: Template) => Promise<void> }) {
  const [name, setName] = useState('')
  const [startDate, setStart] = useState('')
  const [endDate, setEnd] = useState('')
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [timezone, setTz] = useState(here)
  const [dest, setDest] = useState('')
  const [homeCurrency, setHome] = useState(() => homeCountry()?.currency ?? 'AUD')
  const pickDest = (code: string) => {
    setDest(code)
    const c = country(code)
    if (c?.zones[0]) setTz(c.zones[0])
  }
  const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [here]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [template, setTemplate] = useState<Template | null>(null)
  const length = startDate && endDate ? diffDays(startDate, endDate) + 1 : 0

  const pickStart = (v: string) => {
    setStart(v)
    if (template) setEnd(addDays(v, template.days - 1))
    else if (!endDate || endDate < v) setEnd(v)
  }

  const pickTemplate = (t: Template | null) => {
    setTemplate(t)
    if (t?.country) pickDest(t.country)
    if (t && !name.trim()) setName(t.name)
    if (t && startDate) setEnd(addDays(startDate, t.days - 1))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Give the trip a name.')
    if (!startDate || !endDate) return setError('Pick the start and end dates.')
    setError('')
    setBusy(true)
    try {
      await onCreate(
        { name: name.trim(), startDate, endDate: endDate < startDate ? startDate : endDate, timezone, homeCurrency, ...(dest ? { country: dest, currency: country(dest)?.currency } : {}) },
        template ?? undefined,
      )
    } catch (err) {
      const code = (err as { code?: string }).code
      setError(code === 'permission-denied' ? 'Firestore refused to create the trip. Check the security rules are published.' : `Could not create the trip${code ? ` (${code})` : ''}. Try again.`)
      setBusy(false)
    }
  }

  return (
    <Sheet title="New trip" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div>
          <label className="label" htmlFor="trip-name">
            Name
          </label>
          <input id="trip-name" className="input min-h-14 text-lg font-medium" autoFocus placeholder={dest ? `${country(dest)?.name} ${new Date().getFullYear() + 1}` : 'Japan 2027'} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div>
          <label className="label" htmlFor="trip-dest">
            Where to?
          </label>
          <select id="trip-dest" className="input min-h-14" value={dest} onChange={(e) => pickDest(e.target.value)}>
            <option value="">Somewhere else, or several countries</option>
            {COUNTRIES_BY_NAME.map((c) => (
              <option key={c.code} value={c.code}>
                {flag(c.code)} {c.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-muted">Sets the local currency and time, and switches on extras for the country, like phrases and handy info.</p>
        </div>

        <div>
          <span className="label">Start from</span>
          <div className="scroll-x">
            <button type="button" className="chip" data-on={!template} onClick={() => pickTemplate(null)}>
              Blank
            </button>
            {TEMPLATES.filter((t) => !dest || t.country === dest).map((t) => (
              <button type="button" key={t.id} className="chip" data-on={template?.id === t.id} onClick={() => pickTemplate(t)}>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
          {template && <p className="mt-2 text-xs text-muted">{template.blurb} Adds {template.ideas.length} ideas spread over {template.days} days. Change anything you like.</p>}
        </div>

        <div className="flex flex-col gap-3">
          <DateField label="Starts" value={startDate} onChange={pickStart} />
          <DateField label="Ends" value={endDate} min={startDate} onChange={setEnd} />
          {length > 0 && <p className="text-sm text-muted">{length} {length === 1 ? 'day' : 'days'}</p>}
        </div>

        <div>
          <label className="label" htmlFor="trip-tz">
            Timezone
          </label>
          <select id="trip-tz" className="input min-h-14" value={timezone} onChange={(e) => setTz(e.target.value)}>
            {!zones.includes(timezone) && <option>{timezone}</option>}
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-muted">Used to work out what "today" is while you are travelling.</p>
        </div>

        <div>
          <label className="label" htmlFor="trip-home">
            Home currency
          </label>
          <select id="trip-home" className="input min-h-14" value={homeCurrency} onChange={(e) => setHome(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <p className="mt-2 text-xs text-muted">Totals and who owes who are shown in this.</p>
        </div>

        {error && <p className="text-sm text-accent">{error}</p>}
        <button className="btn btn-primary min-h-14 text-base" type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create trip'}
        </button>
      </form>
    </Sheet>
  )
}

function AccountSheet({ trips, onClose }: { trips: Trip[]; onClose: () => void }) {
  const { user, signOut } = useAuth()
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fx, setFx] = useState(seasonOn())
  const alone = trips.filter((t) => t.memberIds.length <= 1).length

  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      await deleteAccount(user!.uid, trips)
      toast('Account deleted')
    } catch (e) {
      const code = (e as { code?: string }).code
      setError(code === 'auth/requires-recent-login' ? 'For safety, sign out and sign in again, then delete the account straight away.' : 'Could not delete the account. Try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet title="Account" onClose={onClose}>
      <div className="flex items-center gap-3">
        <Avatar name={displayName(user!)} size={48} />
        <div className="min-w-0">
          <div className="truncate font-semibold">{displayName(user!)}</div>
          <div className="truncate text-sm text-muted">{user!.email}</div>
        </div>
      </div>
      {currentSeason() && (
        <label className="mt-5 flex items-center justify-between rounded-2xl border border-line p-3.5 text-sm">
          <span>Seasonal effects ({currentSeason()!.glyphs[0]})</span>
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--accent)]"
            checked={fx}
            onChange={(e) => {
              setFx(e.target.checked)
              setSeason(e.target.checked)
            }}
          />
        </label>
      )}
      {!user!.isAnonymous && (
        <Link className="btn mt-3 w-full" to="/config">
          <Icon name="sparkle" className="h-4 w-4" /> Plugins and settings
        </Link>
      )}
      <button className="btn mt-3 w-full" onClick={signOut}>
        <Icon name="logout" className="h-4 w-4" /> {user!.isAnonymous ? 'Leave the demo' : 'Sign out'}
      </button>

      {!user!.isAnonymous && <div className="mt-6 border-t border-line pt-5">
        {!confirming ? (
          <button className="text-sm text-muted underline" onClick={() => setConfirming(true)}>
            Delete my account
          </button>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              This removes you from {trips.length} {trips.length === 1 ? 'trip' : 'trips'}
              {alone > 0 ? ` and deletes the ${alone} where you are the only person` : ''}, then deletes your sign-in. It cannot be undone. Type DELETE to confirm.
            </p>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" />
            {error && <p className="text-sm text-accent">{error}</p>}
            <button className="btn text-red-400" disabled={typed !== 'DELETE' || busy} onClick={remove}>
              {busy ? 'Deleting…' : 'Delete everything'}
            </button>
          </div>
        )}
      </div>}
    </Sheet>
  )
}
