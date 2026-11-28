import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../store'
import { useAuth } from '../auth'
import { parseShare } from '../lib/share'
import Logo from '../components/Logo'
import type { Trip } from '../types'

// Landing page for the installed app's share target: pick a trip, then the add form opens prefilled.
export default function Share() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [trips, setTrips] = useState<Trip[] | null>(null)

  useEffect(() => {
    const q = query(collection(db, 'trips'), where('memberIds', 'array-contains', user!.uid))
    return onSnapshot(q, (snap) => setTrips(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Trip)))
  }, [user])

  const shared = parseShare(params.get('title') ?? '', params.get('text') ?? '', params.get('url') ?? '')
  const to = (id: string) => {
    const q = new URLSearchParams({ add: '1', title: shared.title, maps: shared.mapsUrl, link: shared.link })
    return `/t/${id}/ideas?${q}`
  }

  if (trips?.length === 1) return <Navigate to={to(trips[0].id)} replace />

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card w-full max-w-sm p-6">
        <div className="mb-4 flex items-center gap-3">
          <Logo size={40} />
          <h1 className="display text-2xl font-semibold">Add to which trip?</h1>
        </div>
        {shared.title && <p className="mb-4 truncate text-sm text-muted">{shared.title}</p>}
        {trips === null ? (
          <p className="text-muted">Loading…</p>
        ) : trips.length === 0 ? (
          <Link to="/" className="btn w-full">
            Create a trip first
          </Link>
        ) : (
          <div className="flex flex-col gap-2">
            {trips.map((t) => (
              <Link key={t.id} to={to(t.id)} className="btn min-h-14 justify-start text-left">
                {t.name}
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
