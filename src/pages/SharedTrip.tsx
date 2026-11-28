import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../store'
import { category } from '../lib/constants'
import { fmtDay, fmtRange } from '../lib/dates'
import type { SharedPlan } from '../lib/sharePlan'
import type { Category } from '../types'
import Logo from '../components/Logo'

export default function SharedTrip() {
  const { token } = useParams()
  const [plan, setPlan] = useState<SharedPlan | null | undefined>(undefined)
  const [updated, setUpdated] = useState(0)

  useEffect(() => {
    getDoc(doc(db, 'shares', token!))
      .then((s) => {
        setPlan(s.exists() ? (s.data().data as SharedPlan) : null)
        setUpdated(s.data()?.updatedAt ?? 0)
      })
      .catch(() => setPlan(null))
  }, [token])

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 pb-16 pt-[calc(1rem+env(safe-area-inset-top))]">
      <header className="flex items-center gap-3 py-3">
        <Logo size={34} />
        <span className="display text-xl font-semibold">Tabi</span>
        <span className="ml-auto rounded-full bg-surface2 px-3 py-1 text-xs font-semibold text-muted">Read-only</span>
      </header>

      {plan === undefined && <p className="mt-10 text-muted">Loading the plan…</p>}
      {plan === null && (
        <div className="card mt-10 p-8 text-center">
          <h1 className="display text-2xl font-semibold">This link is not available</h1>
          <p className="mt-2 text-muted">It may have been turned off by the person who shared it.</p>
        </div>
      )}

      {plan && (
        <>
          <h1 className="display mt-6 text-4xl font-semibold">{plan.name}</h1>
          <p className="mt-1 text-muted">{fmtRange(plan.startDate, plan.endDate)}</p>
          {plan.stays.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {plan.stays.map((s, i) => (
                <span key={i} className="rounded-full bg-surface2 px-3 py-1 text-sm">
                  {s.city}
                  {s.hotel ? ` · ${s.hotel}` : ''}
                </span>
              ))}
            </div>
          )}
          {plan.flights.length > 0 && <p className="mt-3 text-sm text-muted">✈️ {plan.flights.map((f) => `${f.number} ${f.from ?? ''}→${f.to ?? ''} ${f.date}`).join(' · ')}</p>}

          <div className="mt-8 flex flex-col gap-4">
            {plan.days.map((d) => (
              <section key={d.date} className="card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="display text-xl font-semibold">{fmtDay(d.date)}</h2>
                  <span className="text-sm text-muted">{d.city}</span>
                </div>
                {d.items.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Nothing planned yet.</p>
                ) : (
                  <ul className="mt-3 flex flex-col gap-2">
                    {d.items.map((i, n) => (
                      <li key={n} className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface2">{category(i.category as Category).icon}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{i.title}</span>
                          {i.place && <span className="block truncate text-xs text-muted">{i.place}</span>}
                        </span>
                        {i.time && <span className="text-sm text-muted">{i.time}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
          {updated > 0 && <p className="mt-6 text-center text-xs text-muted">Updated {new Date(updated).toLocaleString()}</p>}
        </>
      )}

      <div className="card mt-10 flex flex-col items-center gap-2 p-6 text-center">
        <h2 className="display text-xl font-semibold">Plan your own trip</h2>
        <p className="text-sm text-muted">Tabi is a free shared trip planner that works offline.</p>
        <Link to="/" className="btn btn-primary mt-1">
          Open Tabi
        </Link>
      </div>
    </div>
  )
}
