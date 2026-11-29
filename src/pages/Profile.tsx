import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { updateProfile } from 'firebase/auth'
import { auth } from '../firebase'
import { displayName, useAuth } from '../auth'
import { CURRENCIES } from '../destinations/countries'
import { DETAIL_FIELDS, DETAIL_LABELS, DETAIL_LIMITS, STYLES, saveMyProfile, unfollow, useFollowing, useMyProfile, type DetailField, type MyProfile } from '../lib/social'
import { rememberHomeCurrency } from '../lib/tripDefaults'
import { isDemo } from '../lib/demo'
import { toast } from '../lib/toast'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import Logo from '../components/Logo'
import PersonCard from '../components/PersonCard'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-xl px-5 pb-24 pt-[calc(1rem+env(safe-area-inset-top))]">
      <header className="flex items-center justify-between py-3">
        <Link to="/" className="flex items-center gap-3">
          <Logo size={32} />
          <span className="display text-xl font-semibold">Tabi</span>
        </Link>
        <Link to="/" className="btn btn-sm">
          <Icon name="back" className="h-4 w-4" /> Trips
        </Link>
      </header>
      <h1 className="display mt-6 mb-6 text-[2.6rem] leading-none">{title}</h1>
      {children}
    </main>
  )
}

// Someone's profile, opened from their link
export function PersonPage() {
  const { uid } = useParams()
  return (
    <Shell title="Profile">
      <PersonCard uid={uid!} />
    </Shell>
  )
}

export default function Profile() {
  const { user } = useAuth()
  const saved = useMyProfile(user!.uid)
  const following = useFollowing(user!.uid)
  const [p, setP] = useState<MyProfile | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (saved && !p) setP({ ...saved, card: { ...saved.card, name: saved.card.name || displayName(user!) } })
  }, [saved, p, user])

  if (!p) return <Shell title="Your profile">{null}</Shell>

  const setCard = (patch: Partial<MyProfile['card']>) => setP({ ...p, card: { ...p.card, ...patch } })
  const setDetail = (f: DetailField, v: string) => setP({ ...p, details: { ...p.details, [f]: v } })
  const setShare = (f: DetailField, on: boolean) => setP({ ...p, share: { ...p.share, [f]: on } })
  const style = p.card.style ?? []
  const [bm, bd] = (p.details.birthday ?? '').split('-')
  const nameBlank = !p.card.name?.trim()

  const save = async () => {
    if (nameBlank) return
    setBusy(true)
    try {
      await saveMyProfile(user!.uid, p)
      if (!isDemo() && auth.currentUser && auth.currentUser.displayName !== p.card.name) await updateProfile(auth.currentUser, { displayName: p.card.name!.trim() })
      if (p.details.homeCurrency) rememberHomeCurrency(p.details.homeCurrency)
      toast('Profile saved')
    } catch {
      toast("That didn't save. Try again in a moment.", 'error')
    }
    setBusy(false)
  }

  const link = `${window.location.origin}/u/${user!.uid}`

  return (
    <Shell title="Your profile">
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Avatar name={p.card.name || '?'} size={64} />
          <div className="min-w-0 flex-1">
            <label className="label" htmlFor="me-name">
              Name
            </label>
            <input id="me-name" className="input" maxLength={100} value={p.card.name ?? ''} onChange={(e) => setCard({ name: e.target.value })} />
            {nameBlank && <p className="mt-1 text-sm text-accent">Your name can't be empty.</p>}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="me-city">
            Home city
          </label>
          <input id="me-city" className="input" maxLength={120} placeholder="Perth" value={p.card.homeCity ?? ''} onChange={(e) => setCard({ homeCity: e.target.value })} />
        </div>

        <div>
          <span className="label">How you travel</span>
          <div className="flex flex-wrap gap-2">
            {STYLES.map((s) => (
              <button key={s} type="button" className="chip" data-on={style.includes(s)} aria-pressed={style.includes(s)} onClick={() => setCard({ style: style.includes(s) ? style.filter((x) => x !== s) : [...style, s] })}>
                {s}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Your name, home city and travel style are visible to anyone on Tabi.</p>
        </div>

        <section className="card flex flex-col gap-4 p-5">
          <div>
            <h2 className="display text-xl">Details</h2>
            <p className="mt-1 text-sm text-muted">Handy for planning together. Tick "Share" and the people you follow can see it. Everything else stays private to you.</p>
          </div>
          {DETAIL_FIELDS.map((f) => (
            <div key={f}>
              <div className="flex items-center justify-between">
                <label className="label" htmlFor={`me-${f}`}>
                  {DETAIL_LABELS[f]}
                </label>
                <label className="mb-1.5 flex items-center gap-2 text-sm text-muted">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={Boolean(p.share[f])} onChange={(e) => setShare(f, e.target.checked)} /> Share
                </label>
              </div>
              {f === 'birthday' ? (
                <div className="grid grid-cols-2 gap-2">
                  <select id="me-birthday" className="input" aria-label="Birthday day" value={bd ?? ''} onChange={(e) => setDetail('birthday', e.target.value ? `${bm || '01'}-${e.target.value}` : '')}>
                    <option value="">Day</option>
                    {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                      <option key={d} value={d}>
                        {+d}
                      </option>
                    ))}
                  </select>
                  <select className="input" aria-label="Birthday month" value={bm ?? ''} onChange={(e) => setDetail('birthday', e.target.value ? `${e.target.value}-${bd || '01'}` : '')}>
                    <option value="">Month</option>
                    {MONTHS.map((m, i) => (
                      <option key={m} value={String(i + 1).padStart(2, '0')}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              ) : f === 'homeCurrency' ? (
                <select id="me-homeCurrency" className="input" value={p.details.homeCurrency ?? ''} onChange={(e) => setDetail('homeCurrency', e.target.value)}>
                  <option value="">Not set</option>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`me-${f}`}
                  className="input"
                  maxLength={DETAIL_LIMITS[f]}
                  placeholder={f === 'diet' ? 'Vegetarian, no seafood…' : f === 'allergies' ? 'Peanuts, penicillin…' : 'Name and phone number'}
                  value={p.details[f] ?? ''}
                  onChange={(e) => setDetail(f, e.target.value)}
                />
              )}
            </div>
          ))}
        </section>

        <button className="btn btn-primary min-h-13 text-base" disabled={busy || nameBlank} onClick={save}>
          {busy ? 'Saving…' : 'Save profile'}
        </button>

        <section>
          <h2 className="display mb-2 text-xl">Following</h2>
          {following.length === 0 ? (
            <p className="text-sm text-muted">Nobody yet. Follow people from a trip's People page, or open their profile link.</p>
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {following.map((f) => (
                <div key={f.id} className="flex items-center gap-3 p-3">
                  <Avatar name={f.name} size={36} />
                  <Link to={`/u/${f.id}`} className="min-w-0 flex-1 truncate font-medium">
                    {f.name}
                  </Link>
                  <button className="btn btn-sm" onClick={() => unfollow(user!.uid, f.id)}>
                    Unfollow
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {!isDemo() && (
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard
                ?.writeText(link)
                .then(() => toast('Profile link copied'))
                .catch(() => toast(link))
            }}
          >
            <Icon name="link" className="h-4 w-4" /> Copy my profile link
          </button>
        )}
      </div>
    </Shell>
  )
}
