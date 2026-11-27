import { useEffect, useMemo, useState } from 'react'
import { fmtDistance, type Coords } from '../../lib/geo'
import { SHINDO, quakeDistance, recentQuakes, type Quake } from './japan'

export default function Quakes({ at, city }: { at: Coords | null; city: string }) {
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
