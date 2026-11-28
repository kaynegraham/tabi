import { useEffect, useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { nextOrder } from '../lib/schedule'
import { findDupe } from '../lib/dupes'
import { addIdea, scheduleIdea } from '../lib/db'
import { category } from '../lib/constants'
import { fmtDay } from '../lib/dates'
import { geocodeCity } from '../lib/geo'
import { bestPlace } from '../lib/locate'
import { searchPlaces, type Place } from '../lib/places'
import { toast } from '../lib/toast'
import HereSheet from './HereSheet'
import { findMapsUrl, nameFromShare, resolveMapsLink } from '../lib/maps'
import IdeaThumb from './IdeaThumb'
import Icon from './Icon'
import Sheet from './Sheet'

export default function IdeaPicker({ day, onClose }: { day: string; onClose: () => void }) {
  const { trip, ideas, cityOn } = useTrip()
  const { user } = useAuth()
  const [city, setCity] = useState(cityOn(day))
  const [text, setText] = useState('')
  const [found, setFound] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [here, setHere] = useState(false)
  const [find, setFind] = useState('')
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const pool = ideas
    .filter((i) => !i.scheduledDay && (!city || i.city === city))
    .filter((i) => words.every((w) => `${i.title} ${i.city} ${i.placeName ?? ''} ${i.notes ?? ''}`.toLowerCase().includes(w)))
    .sort((a, b) => b.createdAt - a.createdAt)
  const cities = [...new Set(ideas.filter((i) => !i.scheduledDay).map((i) => i.city))]
  const dayCity = cityOn(day) || city || cities[0] || ''

  // a pasted Google Maps link is read as soon as it lands, so the place it points to is ready to add
  const link = findMapsUrl(text)
  const linkUrl = link?.url ?? ''
  const [linked, setLinked] = useState<{ name: string; address?: string; lat?: number; lon?: number; category?: Place['category'] } | 'reading' | 'fail' | null>(null)
  useEffect(() => {
    if (!linkUrl) return setLinked(null)
    const ac = new AbortController()
    setLinked('reading')
    ;(async () => {
      try {
        const r = await resolveMapsLink(linkUrl, ac.signal)
        const name = r.name || nameFromShare(link?.before ?? '')
        if (ac.signal.aborted) return
        const hit = navigator.onLine && name ? await bestPlace(name, dayCity).catch(() => null) : null
        if (ac.signal.aborted) return
        if (!name && r.lat === undefined) return setLinked('fail')
        setLinked({ name: name || hit?.name || 'Pinned place', address: hit?.address, lat: r.lat ?? hit?.lat, lon: r.lon ?? hit?.lon, category: hit?.category })
      } catch {
        if (!ac.signal.aborted) setLinked('fail')
      }
    })()
    return () => ac.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkUrl, dayCity])

  // suggestions from the map as you type
  useEffect(() => {
    if (text.trim().length < 3 || !navigator.onLine || findMapsUrl(text)) return setFound([])
    const ac = new AbortController()
    const t = setTimeout(async () => {
      try {
        const bias = (await geocodeCity(dayCity)) ?? undefined
        setFound(await searchPlaces(text.trim(), bias, ac.signal))
      } catch {
        // offline or busy: typing and adding still works
      }
    }, 350)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [text, dayCity])

  const dupe = findDupe(ideas, text)
  const [confirmed, setConfirmed] = useState('')

  const put = (title: string, extra: Partial<Place> = {}) => {
    const d = findDupe(ideas, title)
    if (d && confirmed !== title) {
      setConfirmed(title)
      toast(`“${d.title}” is already in your ideas. Tap again to add it anyway`)
      return
    }
    addIdea(trip.id, user!, {
      title,
      city: dayCity,
      category: extra.category ?? 'other',
      priority: 'keen',
      ...(extra.address ? { placeName: extra.address } : {}),
      ...(extra.lat !== undefined ? { lat: extra.lat, lon: extra.lon } : {}),
      scheduledDay: day,
      order: nextOrder(ideas, day),
    })
    toast(`Added ${title}`)
    setText('')
    setFound([])
  }

  const addTyped = async () => {
    const title = text.trim()
    if (!title || busy) return
    // a pasted Google Maps link adds the place it points to
    if (link) {
      if (linked && typeof linked === 'object') put(linked.name, { category: linked.category, address: linked.address, lat: linked.lat, lon: linked.lon })
      else if (linked === 'fail') toast('Could not read a place from that link. Type its name instead.', 'error')
      return
    }
    if (dupe && confirmed !== title) return put(title)
    setBusy(true)
    const hit = navigator.onLine ? await bestPlace(title, dayCity) : null
    put(title, hit ? { category: hit.category, address: hit.address, lat: hit.lat, lon: hit.lon } : {})
    setBusy(false)
  }

  return (
    <Sheet title={`Add to ${fmtDay(day)}`} onClose={onClose}>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          addTyped()
        }}
      >
        <input maxLength={LIMITS.title} className="input" autoFocus placeholder={`Type a place or plan${dayCity ? ` in ${dayCity}` : ''}`} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary btn-icon h-12 w-12 shrink-0" disabled={!text.trim() || busy} aria-label="Add">
          <Icon name="plus" />
        </button>
      </form>

      <button className="btn mb-4 w-full min-h-12 justify-start gap-3" onClick={() => setHere(true)}>
        <Icon name="pin" className="h-4 w-4" /> Drop a pin where I am
      </button>
      {here && <HereSheet day={day} onClose={() => setHere(false)} />}

      {text.trim().length >= 3 && (
        <div className="mb-4 flex flex-col gap-2">
          {found.map((p, n) => (
            <button key={n} className="btn min-h-14 justify-start gap-3 text-left" onClick={() => put(p.name, p)}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface3">{category(p.category).icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block truncate text-xs font-normal text-muted">{p.address || category(p.category).label}</span>
              </span>
              <Icon name="plus" className="h-5 w-5 text-accent" />
            </button>
          ))}
          {link ? (
            linked === 'reading' || linked === null ? (
              <p className="rounded-2xl border border-line bg-surface2 px-4 py-3 text-sm text-muted">🔎 Reading the link…</p>
            ) : linked === 'fail' ? (
              <p className="rounded-2xl border border-line bg-surface2 px-4 py-3 text-sm text-keen">Could not read a place from that link. Type its name instead.</p>
            ) : (
              <button className="btn min-h-14 justify-start gap-3 text-left" onClick={addTyped}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface3">{category(linked.category ?? 'other').icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">Add {linked.name}</span>
                  <span className="block truncate text-xs font-normal text-muted">{linked.address || 'From your Google Maps link'}</span>
                </span>
                <Icon name="plus" className="h-5 w-5 text-accent" />
              </button>
            )
          ) : (
            <button className="btn min-h-12 justify-start gap-3 text-left" disabled={busy} onClick={addTyped}>
              <Icon name="plus" className="h-4 w-4 shrink-0" /> <span className="min-w-0 truncate">Add “{text.trim()}” as typed</span>
            </button>
          )}
        </div>
      )}

      {ideas.some((i) => !i.scheduledDay) && (
        <>
          <div className="mb-2 text-xs font-semibold tracking-[0.12em] text-muted uppercase">From your ideas</div>
          <input className="input mb-3 min-h-11 text-sm" type="search" placeholder="Search your ideas" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search your ideas" />
          <div className="scroll-x mb-3">
            <button className="chip" data-on={city === ''} onClick={() => setCity('')}>
              All cities
            </button>
            {cities.map((c) => (
              <button key={c} className="chip" data-on={city === c} onClick={() => setCity(c)}>
                {c}
              </button>
            ))}
          </div>
          {pool.length === 0 && <p className="rounded-2xl border border-dashed border-line p-4 text-center text-sm text-muted">No ideas match.</p>}
          <div className="flex flex-col gap-2">
            {pool.map((i) => (
              <button key={i.id} className="btn min-h-14 justify-start gap-3 text-left" onClick={() => scheduleIdea(trip.id, i.id, day, nextOrder(ideas, day))}>
                <IdeaThumb idea={i} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{i.title}</span>
                  <span className="block text-xs font-normal text-muted">
                    {i.city} · {category(i.category).label}
                  </span>
                </span>
                <Icon name="plus" className="h-5 w-5 text-accent" />
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
