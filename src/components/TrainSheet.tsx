import { useEffect, useRef, useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useTrip } from '../trip'
import { newTrainRef, removeTrain, saveTrain } from '../lib/db'
import { ai, parseJson } from '../lib/ai'
import { geocodeCity } from '../lib/geo'
import { searchPlaces, type Place } from '../lib/places'
import { shrink } from '../lib/photo'
import { toast } from '../lib/toast'
import { KINDS, directionsUrl, downloadIcs, kindOf } from '../lib/transport'
import Sheet from './Sheet'
import TrainTrack from './TrainTrack'
import Icon from './Icon'
import type { Train, TransportKind } from '../types'

export const trainsOn = (trains: Train[], day: string) => trains.filter((t) => t.date === day)

export function TrainRow({ train: t, onOpen }: { train: Train; onOpen: () => void }) {
  const [tracking, setTracking] = useState(false)
  return (
    <div className="flex w-full items-stretch rounded-2xl border border-line bg-surface2 text-left">
      <button className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:bg-surface3" onClick={onOpen}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface3 text-lg">{kindOf(t).icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {t.from} → {t.to}
          </span>
          <span className="block truncate text-xs text-muted">
            {[t.time && `${t.time}${t.arrive ? ` to ${t.arrive}` : ''}`, t.line, t.seats && `seats ${t.seats}`, t.ref && `ref ${t.ref}`].filter(Boolean).join(' · ') || 'Tap to add details'}
          </span>
        </span>
        <Icon name="edit" className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {t.time && (
        <button className="flex shrink-0 items-center gap-1 border-l border-line px-3 text-xs font-semibold text-accent active:bg-surface3" onClick={() => setTracking(true)} aria-label={`Track ${t.from} to ${t.to} on the map`}>
          📡 Track
        </button>
      )}
      {tracking && <TrainTrack train={t} onClose={() => setTracking(false)} />}
    </div>
  )
}

function PlaceInput({ value, onChange, onPick, placeholder, near }: { value: string; onChange: (v: string) => void; onPick: (p: Place) => void; placeholder: string; near: string }) {
  const [found, setFound] = useState<Place[]>([])
  const typed = useRef(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!typed.current || value.trim().length < 2 || !navigator.onLine) return setFound([])
    const ac = new AbortController()
    const t = setTimeout(async () => {
      try {
        const bias = near ? ((await geocodeCity(near, ac.signal).catch(() => null)) ?? undefined) : undefined
        const q = /station|terminal|stop|port|airport|駅/i.test(value) ? value : `${value} station`
        const [a, b] = await Promise.all([searchPlaces(q, bias, ac.signal), searchPlaces(value.trim(), bias, ac.signal)])
        const seen = new Set<string>()
        setFound([...a, ...b].filter((p) => !seen.has(`${p.name}${p.lat.toFixed(3)}`) && seen.add(`${p.name}${p.lat.toFixed(3)}`)).slice(0, 5))
      } catch {
        // offline or aborted: typing still works
      }
    }, 350)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [value, near])

  useEffect(() => {
    if (found.length === 0) return
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setFound([])
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [found.length])

  return (
    <div className="relative" ref={box}>
      <input
        className="input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          typed.current = true
          onChange(e.target.value)
        }}
      />
      {found.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-2xl border border-line bg-surface2 shadow-2xl">
          {found.map((p, n) => (
            <li key={n}>
              <button
                type="button"
                className="flex w-full flex-col border-b border-line px-3 py-2 text-left last:border-0 active:bg-surface3"
                onClick={() => {
                  typed.current = false
                  setFound([])
                  onPick(p)
                }}
              >
                <span className="truncate text-sm font-semibold">{p.name}</span>
                <span className="truncate text-xs text-muted">{p.address || 'Place'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function TrainSheet({ existing, day, onClose }: { existing: Train | null; day?: string; onClose: () => void }) {
  const { trip, days, trains, cityOn } = useTrip()
  const last = trains[trains.length - 1]
  const [kind, setKind] = useState<TransportKind>(existing?.kind ?? 'train')
  const [date, setDate] = useState(existing?.date ?? day ?? days[0] ?? trip.startDate)
  const [time, setTime] = useState(existing?.time ?? '')
  const [arrive, setArrive] = useState(existing?.arrive ?? '')
  const [from, setFrom] = useState(existing?.from ?? last?.to ?? '')
  const [to, setTo] = useState(existing?.to ?? '')
  const [fromAt, setFromAt] = useState<{ lat?: number; lon?: number }>({ lat: existing?.fromLat ?? (existing ? undefined : last?.toLat), lon: existing?.fromLon ?? (existing ? undefined : last?.toLon) })
  const [toAt, setToAt] = useState<{ lat?: number; lon?: number }>({ lat: existing?.toLat, lon: existing?.toLon })
  const [line, setLine] = useState(existing?.line ?? '')
  const [platform, setPlatform] = useState(existing?.platform ?? '')
  const [seats, setSeats] = useState(existing?.seats ?? '')
  const [ref, setRef] = useState(existing?.ref ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [scanning, setScanning] = useState(false)
  const near = cityOn(date)

  const [paste, setPaste] = useState('')
  const [pasting, setPasting] = useState(false)

  const scan = async (f?: File, text?: string) => {
    if (!f && !text) return
    setScanning(true)
    try {
      const r = parseJson<Record<string, string>>(await ai(text ? { kind: 'ticket', text } : { kind: 'ticket', image: await shrink(f!, 1600, 0.8) }))
      if (!r || (!r.from && !r.to && !r.ref)) throw new Error('none')
      if (KINDS.some((k) => k.value === r.kind)) setKind(r.kind as TransportKind)
      if (r.from) {
        setFrom(r.from)
        setFromAt({})
      }
      if (r.to) {
        setTo(r.to)
        setToAt({})
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? '')) setDate(r.date)
      if (/^\d{1,2}:\d{2}$/.test(r.time ?? '')) setTime(r.time.padStart(5, '0'))
      if (/^\d{1,2}:\d{2}$/.test(r.arrive ?? '')) setArrive(r.arrive.padStart(5, '0'))
      if (r.line) setLine(r.line)
      if (r.seats) setSeats(r.seats)
      if (r.platform) setPlatform(r.platform)
      if (r.ref) setRef(r.ref)
      if (r.notes) setNotes((n) => n || r.notes)
      toast('Ticket read. Check the details.')
      setPasting(false)
      setPaste('')
    } catch {
      toast('Could not read that ticket', 'error')
    }
    setScanning(false)
  }

  const draft = (): Omit<Train, 'id'> => ({
    kind,
    date,
    time,
    from: from.trim(),
    to: to.trim(),
    line: line.trim(),
    arrive,
    platform: platform.trim(),
    seats: seats.trim(),
    ref: ref.trim(),
    notes: notes.trim(),
    ...(fromAt.lat !== undefined ? { fromLat: fromAt.lat, fromLon: fromAt.lon } : {}),
    ...(toAt.lat !== undefined ? { toLat: toAt.lat, toLon: toAt.lon } : {}),
    createdAt: existing?.createdAt ?? Date.now(),
  })

  const outside = date && (date < trip.startDate || date > trip.endDate)
  const save = () => {
    if (outside) return
    saveTrain(trip.id, existing?.id ?? newTrainRef(trip.id).id, draft())
    onClose()
  }

  return (
    <Sheet title={existing ? `Edit ${kindOf({ kind }).label.toLowerCase()}` : 'Add a booking'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="scroll-x">
          {KINDS.map((k) => (
            <button key={k.value} type="button" className="chip" data-on={kind === k.value} onClick={() => setKind(k.value)}>
              {k.icon} {k.label}
            </button>
          ))}
        </div>
        <label className="btn btn-sm self-start">
          <Icon name="camera" className="h-4 w-4" /> {scanning ? 'Reading…' : 'Scan a ticket or confirmation'}
          <input type="file" accept="image/*" className="hidden" disabled={scanning} onChange={(e) => (scan(e.target.files?.[0]), (e.target.value = ''))} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-sm" onClick={() => setPasting((v) => !v)}>
            <Icon name="edit" className="h-4 w-4" /> Paste an email or message
          </button>
        </div>
        {pasting && (
          <div className="flex flex-col gap-2">
            <textarea className="input py-3" rows={5} placeholder="Paste the booking confirmation here" value={paste} onChange={(e) => setPaste(e.target.value)} />
            <button type="button" className="btn btn-primary btn-sm self-start" disabled={scanning || paste.trim().length < 20} onClick={() => scan(undefined, paste)}>
              {scanning ? 'Reading…' : 'Fill in the details'}
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="label">From</span>
            <PlaceInput
              value={from}
              near={near}
              placeholder="Tokyo Station"
              onChange={(v) => (setFrom(v), setFromAt({}))}
              onPick={(p) => (setFrom(p.name), setFromAt({ lat: p.lat, lon: p.lon }))}
            />
          </div>
          <div>
            <span className="label">To</span>
            <PlaceInput value={to} near={near} placeholder="Kyoto Station" onChange={(v) => (setTo(v), setToAt({}))} onPick={(p) => (setTo(p.name), setToAt({ lat: p.lat, lon: p.lon }))} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-3 sm:col-span-1">
            <label className="label" htmlFor="trainsheet-1">Date</label>
            <input id="trainsheet-1" className="input" type="date" min={trip.startDate} max={trip.endDate} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="trainsheet-2">Departs</label>
            <input id="trainsheet-2" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="trainsheet-3">Arrives</label>
            <input id="trainsheet-3" className="input" type="time" value={arrive} onChange={(e) => setArrive(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="trainsheet-4">{kind === 'bus' ? 'Bus or operator' : 'Line or name'}</label>
            <input id="trainsheet-4" className="input" maxLength={LIMITS.short} placeholder={kind === 'bus' ? 'Willer Express' : 'Nozomi 25'} value={line} onChange={(e) => setLine(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="trainsheet-5">Platform or bay</label>
            <input id="trainsheet-5" className="input" maxLength={LIMITS.short} value={platform} onChange={(e) => setPlatform(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="trainsheet-6">Seats</label>
            <input id="trainsheet-6" className="input" maxLength={LIMITS.short} placeholder="Car 7, 12A and 12B" value={seats} onChange={(e) => setSeats(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="trainsheet-7">Reservation number</label>
            <input id="trainsheet-7" className="input" maxLength={LIMITS.bookingRef} value={ref} onChange={(e) => setRef(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="trainsheet-8">Notes</label>
          <textarea id="trainsheet-8" className="input py-3" rows={3} maxLength={LIMITS.notes} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {from.trim() && to.trim() && (
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-sm" href={directionsUrl({ ...draft(), id: '' })} target="_blank" rel="noreferrer">
              <Icon name="arrow" className="h-4 w-4" /> Check times in Google Maps
            </a>
            {existing && time && (
              <button className="btn btn-sm" onClick={() => downloadIcs({ ...draft(), id: existing.id }, trip.timezone)}>
                <Icon name="download" className="h-4 w-4" /> Add to my calendar
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-[auto_1fr] gap-2">
          {existing && (
            <button
              className="btn btn-icon"
              aria-label="Delete booking"
              onClick={() => {
                if (!window.confirm(`Delete ${existing.from} → ${existing.to}?`)) return
                removeTrain(trip.id, existing.id)
                onClose()
              }}
            >
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )}
          {outside && <p className="col-span-2 text-sm text-accent">Pick a day within the trip.</p>}
          {time && arrive && arrive < time && <p className="col-span-2 text-sm text-muted">Arrives the next day.</p>}
          <button className="btn btn-primary min-h-12 col-start-2" disabled={!from.trim() || !to.trim() || !date || Boolean(outside)} onClick={save}>
            Save
          </button>
        </div>
      </div>
    </Sheet>
  )
}
