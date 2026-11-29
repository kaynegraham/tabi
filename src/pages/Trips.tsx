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
import Logo, { TabiGlyph } from '../components/Logo'
import Avatar from '../components/Avatar'
import { deleteAccount } from '../lib/account'
import Season, { currentSeason, seasonOn, setSeason } from '../components/Season'
import { toast } from '../lib/toast'
import { toggleTheme } from '../lib/theme'
import { CURRENCIES, country, flag } from '../destinations/countries'
import { countryCode } from '../destinations'

import { checkTripDates, clean, isBlank, LIMITS, longTripNote, tripDateBounds } from '../lib/validate'
import { guessHomeCurrency, rememberHomeCurrency, suggestedStart, suggestName } from '../lib/tripDefaults'
import CountryField from '../components/CountryPicker'
import TimezoneField from '../components/TimezonePicker'
import type { Trip } from '../types'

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
    const q = query(collection(db, 'trips'), where('memberIds', 'array-contains', user!.uid))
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



  const name = displayName(user!)

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-5 pb-16 pt-[calc(1rem+env(safe-area-inset-top))] lg:px-10">
      <header className="flex items-center justify-between py-3 lg:py-6">
        <div className="flex items-center gap-3">
          <Logo size={38} />
          <span className="display text-2xl font-semibold">Tabi</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn btn-icon btn-sm" onClick={toggleTheme} aria-label="Toggle theme">
            <Icon name="moon" className="h-4 w-4" />
          </button>
          <button className="btn btn-sm gap-2 pl-1.5" onClick={() => setAccount(true)}>
            <span aria-hidden>
              <Avatar name={name} size={26} />
            </span>
            <span className="sr-only sm:not-sr-only">Account</span>
          </button>
        </div>
      </header>

      <section className="mt-6 mb-8 flex flex-wrap items-end justify-between gap-4 lg:mt-12 lg:mb-10">
        <div>
          <p className="text-muted">G'day, {name.split(' ')[0]}</p>
          <h1 className="display text-[2.8rem] leading-none lg:text-6xl">{user!.isAnonymous ? 'Example trips' : 'Your trips'}</h1>
        </div>
        {Boolean(trips?.length) && (
          <button className="btn btn-primary min-h-12 px-5" onClick={() => setCreating(true)}>
            <Icon name="plus" className="h-5 w-5" /> New trip
          </button>
        )}
      </section>

      {trips === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1].map((i) => (
            <div key={i} className="card h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className={`grid sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3 ${trips.length ? 'border-t border-line' : ''}`}>
          {trips.map((t) => {
            const s = status(t)
            const code = countryCode(t)
            return (
              <Link key={t.id} to={`/t/${t.id}`} className="group flex items-center gap-4 border-b border-line py-5 transition active:opacity-70">
                <span className="min-w-0 flex-1">
                  <span className={`kicker flex items-center gap-2 ${s.live ? 'text-accent' : ''}`}>
                    {s.live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
                    {s.label}
                  </span>
                  <span className="display mt-1.5 block text-[1.9rem] leading-tight lg:group-hover:underline lg:group-hover:decoration-1 lg:group-hover:underline-offset-4">{t.name}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {fmtRange(t.startDate, t.endDate)} · {t.memberIds.length} {t.memberIds.length === 1 ? 'person' : 'people'}
                  </span>
                </span>
                {t.coverUrl ? (
                  <img src={t.coverUrl} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover opacity-90" loading="lazy" />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-line text-2xl" aria-hidden>
                    {code ? flag(code) : '🧭'}
                  </span>
                )}
              </Link>
            )
          })}

        </div>
      )}

      {loadError && <p className="mt-6 rounded-2xl border border-line bg-surface2 p-4 text-sm text-accent">{loadError}</p>}

      {trips?.length === 0 && !loadError && !user!.isAnonymous && <FirstTrip onCreate={() => setCreating(true)} />}

      <footer className="mt-16 flex flex-col items-center gap-2 text-center text-xs text-muted">
        <span>旅 tabi: journey</span>
        <span>
          <Link className="underline" to="/privacy">Privacy</Link> · <Link className="underline" to="/terms">Terms</Link>
        </span>
      </footer>

      <Season />
      {account && <AccountSheet trips={trips ?? []} onClose={() => setAccount(false)} />}
      {creating && <NewTripSheet recent={[...(trips ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate))} onClose={() => setCreating(false)} onCreate={async (t, template) => {
          const { id, committed } = createTrip(user!, t, template)
          // online: wait for the server so a refusal is shown here; offline it saves locally and syncs later
          if (navigator.onLine) await Promise.race([committed, new Promise((r) => setTimeout(r, 8000))])
          else committed.catch(() => {})
          committed.catch(() => {})
          nav(`/t/${id}`)
        }} />}
    </main>
  )
}

function NewTripSheet({ recent, onClose, onCreate }: { recent: Trip[]; onClose: () => void; onCreate: (t: Parameters<typeof createTrip>[1], template?: Template) => Promise<void> }) {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const today = todayIn(here)
  const [name, setNameRaw] = useState('')
  // once the name is typed by hand Tabi stops suggesting one
  const [nameTyped, setNameTyped] = useState(false)
  const setName = (v: string) => {
    setNameRaw(v)
    setNameTyped(Boolean(v.trim()))
  }
  const [startDate, setStart] = useState('')
  const [endDate, setEnd] = useState('')
  const [timezone, setTz] = useState(here)
  const [dests, setDests] = useState<string[]>([])
  const dest = dests[0] ?? ''
  const [homeCurrency, setHome] = useState(() => guessHomeCurrency(recent))
  const zoneSuggestions = dests.flatMap((c) => country(c)?.zones ?? [])

  // Picking where to go fills in what Tabi can work out, and never overwrites something already chosen.
  const pickDests = (codes: string[], days = template?.days ?? 10) => {
    setDests(codes)
    const zones = codes.flatMap((c) => country(c)?.zones ?? [])
    const main = country(codes[0])
    if (main?.zones[0] && !zones.includes(timezone)) setTz(main.zones[0])
    let start = startDate
    if (codes.length && !startDate && !endDate) {
      start = suggestedStart(today)
      setStart(start)
      setEnd(addDays(start, days - 1))
    }
    if (!nameTyped) setNameRaw(suggestName(codes, start, today))
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [template, setTemplate] = useState<Template | null>(null)
  const length = startDate && endDate ? diffDays(startDate, endDate) + 1 : 0
  const dateProblem = startDate && endDate ? checkTripDates(startDate, endDate, undefined, { isNew: true }) : ''
  const longNote = dateProblem ? '' : longTripNote(startDate, endDate)
  const bounds = tripDateBounds(undefined, { isNew: true })

  const pickStart = (v: string) => {
    setStart(v)
    if (!nameTyped && dests.length) setNameRaw(suggestName(dests, v, today))
    if (template) setEnd(addDays(v, template.days - 1))
    else if (!endDate || endDate < v) setEnd(v)
  }

  const pickTemplate = (t: Template | null) => {
    setTemplate(t)
    if (t?.country && !dests.includes(t.country)) pickDests([t.country, ...dests], t.days)
    if (t && !nameTyped) setNameRaw(t.name)
    if (t && startDate) setEnd(addDays(startDate, t.days - 1))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (isBlank(name)) return setError('Give the trip a name.')
    const problem = checkTripDates(startDate, endDate, undefined, { isNew: true })
    if (problem) return setError(problem)
    setError('')
    setBusy(true)
    rememberHomeCurrency(homeCurrency)
    try {
      await onCreate(
        { name: clean(name, LIMITS.tripName), startDate, endDate, timezone, homeCurrency, ...(dest ? { country: dest, countries: dests, currency: country(dest)?.currency } : {}) },
        template ?? undefined,
      )
    } catch (err) {
      const code = (err as { code?: string }).code
      setError(code === 'permission-denied' ? "That trip didn't save. Check the name and dates, then try again." : `Could not create the trip${code ? ` (${code})` : ''}. Try again.`)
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
          <input id="trip-name" className="input min-h-14 text-lg font-medium" autoFocus maxLength={LIMITS.tripName} placeholder={dest ? `${country(dest)?.name} ${new Date().getFullYear() + 1}` : 'Japan 2027'} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <CountryField
          label="Where to?"
          value={dests}
          onChange={pickDests}
          hint="Pick one or several. Tabi fills in the currency, time zone and name, and switches on extras like phrases and handy info."
        />

        <div>
          <span className="label">Start from</span>
          <div className="scroll-x">
            <button type="button" className="chip" data-on={!template} onClick={() => pickTemplate(null)}>
              Blank
            </button>
            {TEMPLATES.filter((t) => !dests.length || dests.includes(t.country ?? '')).map((t) => (
              <button type="button" key={t.id} className="chip" data-on={template?.id === t.id} onClick={() => pickTemplate(t)}>
                {t.emoji} {t.name}
              </button>
            ))}
          </div>
          {template && <p className="mt-2 text-xs text-muted">{template.blurb} Adds {template.ideas.length} ideas spread over {template.days} days. Change anything you like.</p>}
        </div>

        <div className="flex flex-col gap-3">
          <DateField label="Starts" value={startDate} min={bounds.min} max={bounds.max} onChange={pickStart} />
          <DateField label="Ends" value={endDate} min={startDate || bounds.min} max={bounds.max} onChange={setEnd} />
          {dateProblem ? <p className="text-sm text-accent">{dateProblem}</p> : longNote ? <p className="text-sm text-muted">{longNote}</p> : length > 0 && <p className="text-sm text-muted">{length} {length === 1 ? 'day' : 'days'}</p>}
        </div>

        <TimezoneField label="Time zone" value={timezone} onChange={setTz} suggested={zoneSuggestions} hint={'Used to work out what "today" is while you are travelling.'} />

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
        <button className="btn btn-primary min-h-14 text-base" type="submit" disabled={busy || Boolean(dateProblem)}>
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
      <Link className="btn btn-primary mt-5 w-full" to="/me">
        <Icon name="user" className="h-4 w-4" /> Your profile
      </Link>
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

function FirstTrip({ onCreate }: { onCreate: () => void }) {
  const nav = useNavigate()
  const [link, setLink] = useState('')
  const code = link.trim().match(/join\/([A-Za-z0-9_-]+)/)?.[1] ?? (/^[A-Za-z0-9_-]{4,}$/.test(link.trim()) ? link.trim() : '')
  return (
    <section className="relative grid gap-10 overflow-hidden rounded-3xl border border-line bg-surface p-7 sm:p-10 lg:grid-cols-[1.2fr_1fr] lg:p-14">
      <TabiGlyph className="pointer-events-none absolute -right-8 -bottom-16 h-64 w-64 text-fg/[0.05] lg:h-96 lg:w-96" />
      <div className="relative">
        <span className="kicker">Your first journey</span>
        <h2 className="display mt-3 text-4xl leading-tight lg:text-5xl">Where are you headed?</h2>
        <p className="mt-4 max-w-md text-muted">Make a trip, invite the people you are going with, and start dropping in ideas. Sort them into days whenever you are ready.</p>
        <button className="btn btn-primary mt-7 min-h-12 px-6" onClick={onCreate}>
          <Icon name="plus" className="h-5 w-5" /> Plan a trip
        </button>
      </div>
      <form
        className="relative flex flex-col gap-3 self-end border-t border-line pt-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10"
        onSubmit={(e) => {
          e.preventDefault()
          if (code) nav(`/join/${code}`)
        }}
      >
        <label className="kicker" htmlFor="invite-link">
          Joining someone else's trip?
        </label>
        <p className="text-sm text-muted">Paste the invite link they sent you.</p>
        <input id="invite-link" className="input" placeholder="https://tabi.com.au/join/…" value={link} onChange={(e) => setLink(e.target.value)} />
        <button className="btn min-h-11" type="submit" disabled={!code}>
          Join the trip
        </button>
      </form>
    </section>
  )
}
