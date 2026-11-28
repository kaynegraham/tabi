import { useMemo, useRef, useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useAuth, displayName } from '../auth'
import { useTrip } from '../trip'
import { useSpots } from '../lib/useSpots'
import { MAKES, POPULAR } from '../lib/cars'
import { dayOf } from '../lib/dates'
import { newSpotRef, removeSpot, saveSpot } from '../lib/db'
import { shrink } from '../lib/photo'
import { toast } from '../lib/toast'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import type { Spot } from '../types'

const here = () =>
  new Promise<{ lat: number; lon: number } | null>((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }), () => resolve(null), { timeout: 6000, maximumAge: 60000 })
  })

export default function Spots() {
  const { trip, members } = useTrip()
  const spots = useSpots(trip.id)
  const [adding, setAdding] = useState(false)
  const [make, setMake] = useState('')
  const [look, setLook] = useState<Spot | null>(null)

  const makes = useMemo(() => {
    const counts = new Map<string, number>()
    spots.forEach((s) => counts.set(s.make, (counts.get(s.make) ?? 0) + 1))
    return [...counts].sort((a, b) => b[1] - a[1])
  }, [spots])
  const models = new Set(spots.map((s) => `${s.make} ${s.model}`)).size
  const rare = spots.filter((s) => s.rare).length
  const shown = make ? spots.filter((s) => s.make === make) : spots
  const board = members
    .map((m) => ({ name: m.name, n: spots.filter((s) => s.uploaderId === m.id).length }))
    .filter((m) => m.n > 0)
    .sort((a, b) => b.n - a.n)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          [spots.length, 'spotted'],
          [models, 'models'],
          [rare, 'rare ★'],
        ].map(([n, l]) => (
          <div key={l} className="card p-3">
            <div className="display text-3xl font-semibold">{n}</div>
            <div className="text-xs text-muted">{l}</div>
          </div>
        ))}
      </div>

      <button className="btn btn-primary min-h-14 text-base" onClick={() => setAdding(true)}>
        <Icon name="camera" /> Spot a car
      </button>

      {board.length > 1 && (
        <div className="flex flex-wrap gap-2 text-sm text-muted">
          {board.map((b, i) => (
            <span key={b.name} className="rounded-full bg-surface2 px-3 py-1">
              {i === 0 ? '🏆 ' : ''}
              {b.name} {b.n}
            </span>
          ))}
        </div>
      )}

      {makes.length > 0 && (
        <div className="scroll-x">
          <button className="chip" data-on={!make} onClick={() => setMake('')}>
            All {spots.length}
          </button>
          {makes.map(([m, n]) => (
            <button key={m} className="chip" data-on={make === m} onClick={() => setMake(make === m ? '' : m)}>
              {m} {n}
            </button>
          ))}
        </div>
      )}

      {spots.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <span className="text-5xl">🏎️</span>
          <h2 className="display text-2xl font-semibold">Nothing spotted yet</h2>
          <p className="max-w-sm text-muted">Snap anything cool you see: an R34 in a car park, a kei truck, a Daikoku regular. Tabi keeps the tally, the place and the time.</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {shown.map((s) => (
          <button key={s.id} className="card flex items-center gap-3 p-2.5 text-left transition active:scale-[0.99]" onClick={() => setLook(s)}>
            {s.thumb ? <img src={s.thumb} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-surface2 text-3xl">🚗</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.rare && <span className="text-keen">★ </span>}
                {s.make} {s.model}
              </span>
              <span className="block truncate text-xs text-muted">
                {[s.city, new Date(s.takenAt).toLocaleString('en-AU', { timeZone: trip.timezone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), s.uploaderName].filter(Boolean).join(' · ')}
              </span>
              {s.note && <span className="block truncate text-sm">{s.note}</span>}
            </span>
          </button>
        ))}
      </div>

      {adding && <AddSpot onClose={() => setAdding(false)} />}
      {look && (
        <Sheet title={`${look.make} ${look.model}`} onClose={() => setLook(null)}>
          {look.thumb && <img src={look.thumb} alt="" className="mb-3 w-full rounded-2xl" />}
          {look.note && <p className="mb-3">{look.note}</p>}
          <p className="text-sm text-muted">
            {look.city && `${look.city} · `}
            {new Date(look.takenAt).toLocaleString('en-AU', { timeZone: trip.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {look.uploaderName}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {look.lat !== undefined ? (
              <a className="btn" href={`https://www.google.com/maps?q=${look.lat},${look.lon}`} target="_blank" rel="noreferrer">
                <Icon name="pin" className="h-4 w-4" /> Where
              </a>
            ) : (
              <span />
            )}
            <button
              className="btn"
              onClick={() => {
                removeSpot(trip.id, look.id)
                setLook(null)
              }}
            >
              <Icon name="trash" className="h-4 w-4" /> Delete
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function AddSpot({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const { trip, cityOn } = useTrip()
  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [note, setNote] = useState('')
  const [rare, setRare] = useState(false)
  const [thumb, setThumb] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const suggestions = MAKES[make] ?? []

  const photo = async (f?: File) => {
    if (!f) return
    try {
      setThumb(await shrink(f, 640, 0.72))
    } catch {
      toast('Could not read that photo', 'error')
    }
  }

  const save = async () => {
    setBusy(true)
    const pos = await here()
    const takenAt = Date.now()
    const day = dayOf(takenAt, trip.timezone)
    saveSpot(trip.id, newSpotRef(trip.id).id, {
      make: make.trim() || 'Unknown',
      model: model.trim(),
      note: note.trim(),
      rare,
      ...(thumb ? { thumb } : {}),
      takenAt,
      day,
      city: cityOn(day),
      ...pos,
      uploaderId: user!.uid,
      uploaderName: displayName(user!),
    } as Omit<Spot, 'id'>)
    toast(rare ? 'Rare one logged ★' : 'Spotted')
    onClose()
  }

  return (
    <Sheet title="Spot a car" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <button className="flex h-40 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line text-muted" onClick={() => input.current?.click()}>
          {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <span className="flex items-center gap-2"><Icon name="camera" /> Take or choose a photo</span>}
        </button>
        <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (photo(e.target.files?.[0]), (e.target.value = ''))} />

        <div className="flex flex-wrap gap-2">
          {POPULAR.map((m) => (
            <button key={m} className="chip" data-on={make === m} onClick={() => setMake(m)}>
              {m}
            </button>
          ))}
        </div>
        <input maxLength={LIMITS.short} className="input" placeholder="Make" value={make} onChange={(e) => setMake(e.target.value)} />
        <input maxLength={LIMITS.short} className="input" list="car-models" placeholder="Model (R34 GT-R, Cappuccino…)" value={model} onChange={(e) => setModel(e.target.value)} />
        <datalist id="car-models">
          {suggestions.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </datalist>
        <input maxLength={LIMITS.notes} className="input" placeholder="Note (colour, mods, where…)" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="flex items-center gap-3 rounded-2xl border border-line p-3.5">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={rare} onChange={(e) => setRare(e.target.checked)} />
          <span>★ Rare find</span>
        </label>
        <p className="text-xs text-muted">Where you are is saved with the spot if your phone allows it.</p>
        <button className="btn btn-primary min-h-12" disabled={busy || (!make.trim() && !model.trim() && !thumb)} onClick={save}>
          {busy ? 'Saving…' : 'Log it'}
        </button>
      </div>
    </Sheet>
  )
}
