import { useEffect, useRef, useState, type FormEvent } from 'react'
import { clean, isBlank, LIMITS, normalizeUrl } from '../lib/validate'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addIdea, editIdea, removeIdea } from '../lib/db'
import { CATEGORIES, PRIORITIES, category as categoryOf } from '../lib/constants'
import { findMapsUrl, looksLikeUrl, nameFromShare, parseMapsUrl, resolveMapsLink } from '../lib/maps'
import { geocodeCity } from '../lib/geo'
import { matchPlace, searchPlaces, type Place } from '../lib/places'
import { findDupe } from '../lib/dupes'
import { ai, parseJson, aiPlace } from '../lib/ai'
import { shrink } from '../lib/photo'
import { toast } from '../lib/toast'
import Icon from './Icon'
import Sheet from './Sheet'
import type { Category, Idea, Priority } from '../types'

export interface IdeaPrefill {
  title?: string
  mapsUrl?: string
  link?: string
}

export default function IdeaForm({
  idea,
  defaultCity = '',
  initial,
  onClose,
}: {
  idea?: Idea
  defaultCity?: string
  initial?: IdeaPrefill
  onClose: () => void
}) {
  const { user } = useAuth()
  const { trip, cities, ideas, pack } = useTrip()
  const [title, setTitle] = useState(idea?.title ?? initial?.title ?? '')
  const [city, setCity] = useState(idea?.city ?? defaultCity)
  const [cat, setCat] = useState<Category>(idea?.category ?? 'sight')
  const [prio, setPrio] = useState<Priority>(idea?.priority ?? 'keen')
  const [placeName, setPlace] = useState(idea?.placeName ?? '')
  const [mapsUrl, setMaps] = useState(idea?.mapsUrl ?? initial?.mapsUrl ?? '')
  const [link, setLink] = useState(idea?.link ?? initial?.link ?? '')
  const [notes, setNotes] = useState(idea?.notes ?? '')
  const [time, setTime] = useState(idea?.scheduledTime ?? '')
  const [coords, setCoords] = useState<{ lat?: number; lon?: number }>({ lat: idea?.lat, lon: idea?.lon })
  const [results, setResults] = useState<Place[]>([])
  const [dismissed, setDismissed] = useState(false)
  const [linkState, setLinkState] = useState<'' | 'reading' | 'ok' | 'fail'>('')
  const [again, setAgain] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(Boolean(idea?.placeName || idea?.mapsUrl || idea?.link || idea?.notes || idea?.scheduledTime || initial?.mapsUrl || initial?.link))
  const [photo, setPhoto] = useState(idea?.imageUrl ?? '')
  const typed = useRef(false)
  const previewed = useRef('')
  const enriched = useRef('')
  const catTouched = useRef(Boolean(idea))
  const [reading, setReading] = useState(false)

  const snap = async (f?: File) => {
    if (!f) return
    setReading(true)
    try {
      const r = parseJson<{ name?: string; jp?: string; city?: string; category?: string; notes?: string }>(await ai({ kind: 'place', image: await shrink(f, 1400, 0.8), place: aiPlace(trip, pack) }))
      if (!r?.name) throw new Error('none')
      typed.current = true
      setTitle(r.name)
      if (r.city && !city) setCity(r.city)
      if (CATEGORIES.some((c) => c.value === r.category) && !catTouched.current) setCat(r.category as Category)
      const notesText = [r.jp, r.notes].filter(Boolean).join('\n')
      if (notesText) setNotes((cur) => cur || notesText)
      setMore(true)
      toast('Got it. Pick the right place from the list to pin it.')
    } catch {
      toast('Could not tell what that is', 'error')
    }
    setReading(false)
  }

  useEffect(() => {
    if (!typed.current || title.trim().length < 3) {
      setResults([])
      return
    }
    const ac = new AbortController()
    const t = setTimeout(async () => {
      try {
        const bias = city ? await geocodeCity(city, ac.signal).catch(() => null) : null
        const found = await searchPlaces(title.trim(), bias ?? undefined, ac.signal)
        if (!ac.signal.aborted) setResults(found.slice(0, 5))
      } catch {
        // offline or aborted: just no suggestions
      }
    }, 400)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [title, city, again])

  // Pasted a link? Follow it (short links included) and read the place name, pin and photo from where it leads.
  useEffect(() => {
    const url = [link, mapsUrl, placeName].map((v) => v.trim()).find(looksLikeUrl)
    if (!url || url === previewed.current || idea) return
    const ac = new AbortController()
    previewed.current = url
    setLinkState('reading')
    ;(async () => {
      try {
        const r = await resolveMapsLink(url, ac.signal)
        if (ac.signal.aborted) return
        if (r.name) setTitle((cur) => cur || r.name!)
        if (r.lat !== undefined) setCoords((cur) => (cur.lat === undefined ? { lat: r.lat, lon: r.lon } : cur))
        if (r.image) setPhoto((cur) => cur || r.image!)
        if (r.url && r.url !== url && /google\./i.test(r.url) && !link.trim()) setMaps((cur) => (cur === url ? r.url : cur))
        setLinkState(r.name || r.lat !== undefined ? 'ok' : 'fail')
      } catch {
        if (!ac.signal.aborted) setLinkState('fail')
      }
    })()
    return () => ac.abort()
  }, [link, mapsUrl, placeName, idea])

  // From a Google Maps pin, fill in the address, city, category and exact spot from the map data
  useEffect(() => {
    if (idea || !mapsUrl.trim() || (!title.trim() && coords.lat === undefined) || enriched.current === mapsUrl.trim()) return
    const ac = new AbortController()
    const t = setTimeout(async () => {
      enriched.current = mapsUrl.trim()
      try {
        const at = coords.lat !== undefined ? { lat: coords.lat, lon: coords.lon! } : city ? ((await geocodeCity(city, ac.signal).catch(() => null)) ?? undefined) : undefined
        const hit = await matchPlace(title.trim(), at, ac.signal)
        if (!hit || ac.signal.aborted) return
        // a link that is only a point on the map: the name comes from what is there
        if (hit.name) setTitle((cur) => cur || hit.name)
        setPlace((cur) => cur || hit.address)
        setCoords((cur) => (cur.lat === undefined ? { lat: hit.lat, lon: hit.lon } : cur))
        const match = cities.find((c) => hit.admin.some((a) => a.toLowerCase() === c.toLowerCase()))
        setCity((cur) => cur || match || hit.admin[0] || '')
        if (!catTouched.current && hit.category !== 'other') setCat(hit.category)
      } catch {
        // offline: the name and pin already read are kept
      }
    }, 700)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [mapsUrl, title, coords.lat, coords.lon, city, cities, idea])

  // click anywhere else, or press Escape, to put the suggestions away
  useEffect(() => {
    if (results.length === 0) return
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setDismissed(true)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setDismissed(true)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', key)
    }
  }, [results.length])

  const pick = (r: Place) => {
    typed.current = false
    setResults([])
    setTitle(r.name)
    const match = cities.find((c) => r.admin.some((a) => a.toLowerCase() === c.toLowerCase()))
    if (match) setCity(match)
    else if (!city) setCity(r.admin[0] ?? '')
    setPlace(r.address)
    setCoords({ lat: r.lat, lon: r.lon })
    if (!catTouched.current && r.category !== 'other') setCat(r.category)
    setMore(true)
  }

  const dupe = findDupe(ideas, title, idea?.id)

  const goodLink = normalizeUrl(link)
  const goodMaps = looksLikeUrl(placeName.trim()) ? placeName.trim() : normalizeUrl(mapsUrl)
  const problem = isBlank(title)
    ? 'Give it a name.'
    : isBlank(city)
      ? 'Which city is it in?'
      : goodLink === null
        ? 'The link does not look like a web address.'
        : goodMaps === null
          ? 'The map link does not look like a web address.'
          : ''

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    const place = clean(placeName, LIMITS.url)
    const pastedMaps = looksLikeUrl(place)
    const data = {
      title: clean(title, LIMITS.title),
      city: clean(city, LIMITS.city),
      category: cat,
      priority: prio,
      placeName: pastedMaps ? '' : place.slice(0, LIMITS.placeName),
      mapsUrl: pastedMaps ? place : (goodMaps ?? ''),
      link: goodLink ?? '',
      notes: notes.trim().slice(0, LIMITS.notes),
      lat: coords.lat,
      lon: coords.lon,
      ...(photo && !idea ? { imageUrl: photo, imageTried: true } : {}),
    }
    try {
      localStorage.setItem(`tabi:city:${trip.id}`, data.city)
    } catch {
      // storage unavailable
    }
    if (idea) {
      const renamed = data.title !== idea.title || data.city !== idea.city
      editIdea(trip.id, idea.id, { ...data, scheduledTime: time || null, ...(renamed ? { imageTried: false, imageUrl: '' } : {}) })
    } else {
      addIdea(trip.id, user!, { ...data, scheduledTime: time || null })
      toast(`Added ${data.title}`)
    }
    onClose()
  }

  const remove = () => {
    if (idea && window.confirm(`Delete "${idea.title}"?`)) {
      removeIdea(trip.id, idea.id)
      onClose()
    }
  }

  return (
    <Sheet title={idea ? 'Edit idea' : 'Add idea'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        {!idea && (
          <label className="btn btn-sm self-start">
            <Icon name="camera" className="h-4 w-4" /> {reading ? 'Reading…' : 'Snap a sign, poster or menu'}
            <input type="file" accept="image/*" className="hidden" disabled={reading} onChange={(e) => (snap(e.target.files?.[0]), (e.target.value = ''))} />
          </label>
        )}
        <div className="relative" ref={box}>
          <input
            className="input min-h-14 text-lg font-medium"
            required
            maxLength={LIMITS.url}
            autoFocus={!idea}
            placeholder="What is it? Start typing a place"
            value={title}
            onChange={(e) => {
              const v = e.target.value
              setDismissed(false)
              // a pasted Google Maps link is a place, not a name: keep the link and read what it says. Shared text often
              // arrives as "Place name https://maps.app.goo.gl/..." so the link can sit anywhere in what was pasted.
              const found = findMapsUrl(v)
              if (found) {
                typed.current = false
                setResults([])
                previewed.current = ''
                setMaps(found.url)
                const m = parseMapsUrl(found.url)
                setTitle(m.name ?? nameFromShare(found.before))
                setCoords(m.lat !== undefined ? { lat: m.lat, lon: m.lon } : {})
                setMore(true)
                return
              }
              if (looksLikeUrl(v)) {
                typed.current = false
                setResults([])
                previewed.current = ''
                setMaps(v.trim())
                setTitle('')
                setMore(true)
                return
              }
              typed.current = true
              setCoords({})
              setTitle(v)
            }}
          />
          {!idea && linkState !== '' && (
            <p className={`mt-2 text-sm ${linkState === 'fail' ? 'text-keen' : 'text-muted'}`}>
              {linkState === 'reading' && '🔎 Reading the link…'}
              {linkState === 'ok' && '✅ Got it from the link. Check the details below.'}
              {linkState === 'fail' && 'Could not read a place from that link. Type the name and pick it from the list.'}
            </p>
          )}
          {idea && results.length === 0 && (
            <button
              type="button"
              className="mt-2 text-sm font-medium text-accent"
              onClick={() => {
                typed.current = true
                setDismissed(false)
                setAgain((n) => n + 1)
              }}
            >
              📍 Pin in the wrong spot? Find this place again
            </button>
          )}
          {results.length > 0 && !dismissed && (
            <ul className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-2xl border border-line bg-surface2 shadow-2xl">
              {results.map((r, n) => (
                <li key={`${r.lat},${r.lon},${n}`}>
                  <button type="button" className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 active:bg-surface3" onClick={() => pick(r)}>
                    <span className="text-xl">{categoryOf(r.category).icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.name}</span>
                      <span className="block truncate text-xs text-muted">{r.address || 'Place'}</span>
                    </span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="w-full px-4 py-2.5 text-left text-sm text-muted active:bg-surface3" onClick={() => setDismissed(true)}>
                  Not here? Keep what I typed
                </button>
              </li>
            </ul>
          )}
        </div>
        {dupe && <p className="-mt-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm">Already in your ideas: “{dupe.title}” ({dupe.city})</p>}

        <div>
          <label className="label" htmlFor="ideaform-1">City</label>
          <input id="ideaform-1" className="input" required maxLength={LIMITS.city} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
          {cities.length > 0 && (
            <div className="scroll-x mt-2">
              {cities.map((c) => (
                <button type="button" key={c} className="chip" data-on={city === c} onClick={() => setCity(c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.value}
                className="chip"
                data-on={cat === c.value}
                onClick={() => {
                  catTouched.current = true
                  setCat(c.value)
                }}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="label">How big a deal is it?</span>
          <div className="flex gap-2">
            {PRIORITIES.map((p) => (
              <button type="button" key={p.value} className="chip" data-on={prio === p.value} onClick={() => setPrio(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">{PRIORITIES.find((p) => p.value === prio)?.hint}</p>
        </div>

        {more ? (
          <div className="flex flex-col gap-3">
            <div>
              <label className="label" htmlFor="ideaform-2">Place name, address or Google Maps link</label>
              <input id="ideaform-2" className="input" maxLength={LIMITS.url} value={placeName} onChange={(e) => setPlace(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ideaform-3">Maps URL (optional, one is generated from the place if empty)</label>
              <input id="ideaform-3" className="input" inputMode="url" maxLength={LIMITS.url} value={mapsUrl} onChange={(e) => setMaps(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ideaform-4">Link</label>
              <input id="ideaform-4" className="input" inputMode="url" maxLength={LIMITS.url} placeholder="example.com" value={link} onChange={(e) => setLink(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ideaform-5">Time</label>
              <input id="ideaform-5" className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="ideaform-6">Notes</label>
              <textarea id="ideaform-6" className="input py-3" rows={3} maxLength={LIMITS.notes} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-sm self-start" onClick={() => setMore(true)}>
            <Icon name="plus" className="h-4 w-4" /> Place, link, notes
          </button>
        )}

        {problem && (title || city) && <p className="text-sm text-accent">{problem}</p>}
        <button className="btn btn-primary min-h-13 text-base" type="submit" disabled={Boolean(problem)}>
          {idea ? 'Save' : dupe ? 'Add anyway' : 'Add idea'}
        </button>
        {idea && (
          <button type="button" className="btn btn-ghost text-accent" onClick={remove}>
            <Icon name="trash" className="h-4 w-4" /> Delete
          </button>
        )}
      </form>
    </Sheet>
  )
}
