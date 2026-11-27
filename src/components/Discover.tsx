import { plugins } from '../config'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addIdea } from '../lib/db'
import { discoverPreset, discoverSearch, type Discovery } from '../lib/discover'
import { findPreset, GROUPS } from '../lib/discoverGroups'
import { cached, distanceKm, remember } from '../lib/geo'
import { placeInfo, popularityFor, tierOf, type PlaceInfo } from '../lib/placeInfo'
import { toast } from '../lib/toast'
import IdeaThumb from './IdeaThumb'
import Icon from './Icon'
import Sheet from './Sheet'

const DAY = 864e5

export default function Discover(props: { city?: string; onClose: () => void }) {
  if (!plugins.discover) {
    return (
      <Sheet title="Discover" onClose={props.onClose}>
        <p className="text-muted">Discover is turned off on this copy of Tabi. An admin can switch it on at /config.</p>
      </Sheet>
    )
  }
  return <DiscoverSheet {...props} />
}

function DiscoverSheet({ city: initial, onClose }: { city?: string; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, ideas, cities } = useTrip()
  const [city, setCity] = useState(initial || cities[0] || '')
  const [groupKey, setGroupKey] = useState('highlights')
  const [presetId, setPresetId] = useState('top')
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<Discovery[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setTry] = useState(0)
  const [views, setViews] = useState<Record<string, number>>({})
  const [open, setOpen] = useState<Discovery | null>(null)

  const group = GROUPS.find((g) => g.key === groupKey)!
  const preset = search ? undefined : findPreset(presetId)
  const fromWikipedia = Boolean(preset && 'wiki' in preset)

  useEffect(() => {
    if (!city || (!search && !preset)) return
    const key = `tabi:disc3:${city.toLowerCase()}:${search ? `q:${search.toLowerCase()}` : presetId}`
    const ttl = fromWikipedia ? 7 * DAY : DAY
    const hit = cached<{ t: number; items: Discovery[] }>(key)
    if (hit && attempt === 0 && Date.now() - hit.t < ttl) {
      setItems(hit.items)
      setError('')
      return
    }
    setItems(null)
    setError('')
    const ac = new AbortController()
    ;(search ? discoverSearch(city, search, ac.signal) : discoverPreset(city, presetId, ac.signal))
      .then((found) => {
        if (found.length) remember(key, { t: Date.now(), items: found })
        setItems(found)
      })
      .catch((e: Error) => {
        if (!ac.signal.aborted) setError(`Could not load suggestions: ${e.message || 'check your connection'}.`)
      })
    return () => ac.abort()
  }, [city, presetId, search, attempt, preset, fromWikipedia])

  // how much attention each suggestion gets, so busy places can be told from quiet ones
  useEffect(() => {
    if (!items?.length || !navigator.onLine) return
    const ac = new AbortController()
    popularityFor(items, (k, v) => setViews((cur) => ({ ...cur, [k]: v })), ac.signal).catch(() => {})
    return () => ac.abort()
  }, [items])

  const pickGroup = (key: string) => {
    const g = GROUPS.find((x) => x.key === key)!
    setGroupKey(key)
    setPresetId(g.presets[0].id)
    setSearch('')
    setText('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSearch(text.trim())
  }

  const have = new Set(ideas.map((i) => i.title.toLowerCase()))

  const add = (d: Discovery) => {
    addIdea(trip.id, user!, {
      title: d.name,
      city,
      category: d.category,
      priority: 'maybe',
      placeName: d.address ?? '',
      lat: d.lat,
      lon: d.lon,
      imageUrl: d.imageUrl,
      imageTried: true,
    })
    toast(`Added ${d.name}`)
  }

  return (
    <Sheet title="Discover" onClose={onClose}>
      <div className="scroll-x mb-3">
        {cities.map((c) => (
          <button key={c} className="chip" data-on={city === c} onClick={() => setCity(c)}>
            {c}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="relative mb-4">
        <input
          className="input min-h-12 pr-12"
          placeholder={`Search ${city || 'a city'}: ramen, arcade, Daikoku…`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (!e.target.value) setSearch('')
          }}
        />
        <button className="btn btn-icon btn-sm absolute top-1/2 right-1.5 -translate-y-1/2" type="submit" aria-label="Search">
          <Icon name="arrow" className="h-4 w-4" />
        </button>
      </form>

      <div className="scroll-x mb-2">
        {GROUPS.map((g) => (
          <button key={g.key} className="chip" data-on={!search && groupKey === g.key} onClick={() => pickGroup(g.key)}>
            <span>{g.icon}</span> {g.label}
          </button>
        ))}
      </div>
      {!search && group.presets.length > 1 && (
        <div className="scroll-x mb-3">
          {group.presets.map((p) => (
            <button key={p.id} className="chip border-line text-xs" data-on={presetId === p.id} onClick={() => setPresetId(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
      )}
      {search && <p className="mb-3 text-sm text-muted">Results for "{search}" near {city}</p>}

      {error && (
        <div className="rounded-2xl border border-line bg-surface2 p-4 text-sm">
          <p className="text-accent">{error}</p>
          <button className="btn btn-sm mt-3" onClick={() => setTry((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}
      {!error && items === null && (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface2" />
          ))}
        </div>
      )}
      {items?.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
          Nothing found. Try a different filter, or search for a specific name or dish above.
        </p>
      )}
      <div className="flex flex-col gap-2">
        {items?.map((d) => {
          const added = have.has(d.name.toLowerCase())
          return (
            <div key={d.key} className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface2 p-2.5 active:bg-surface3 lg:hover:border-surface3" onClick={() => setOpen(d)}>
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`More about ${d.name}`}>
                <IdeaThumb idea={{ imageUrl: d.imageUrl, category: d.category }} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{d.name}</span>
                  <span className="block truncate text-xs text-muted">{d.kind}</span>
                  <PopBadge views={views[d.key]} />
                </span>
              </button>
              <span className="shrink-0 text-lg text-muted" aria-hidden>›</span>
              <button className="btn btn-icon btn-sm shrink-0" disabled={added} onClick={(e) => (e.stopPropagation(), add(d))} aria-label={`Add ${d.name}`}>
                <Icon name={added ? 'check' : 'plus'} className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
      {items && items.length > 0 && (
        <p className="mt-4 text-xs text-muted">
          {fromWikipedia ? 'Notable places and photos from Wikipedia.' : 'Named places from OpenStreetMap, nearest first. No photos or ratings are available for these, so check reviews before you go.'}
        </p>
      )}
      {open && (
        <Detail
          d={open}
          views={views}
          all={items ?? []}
          added={have.has(open.name.toLowerCase())}
          onAdd={() => add(open)}
          onOpen={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </Sheet>
  )
}

const DOTS = ['bg-emerald-500', 'bg-lime-500', 'bg-amber-500', 'bg-orange-500', 'bg-red-500']

function PopBadge({ views }: { views?: number }) {
  const t = tierOf(views)
  if (!t) return null
  return (
    <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[t.level]}`} /> {t.label}
    </span>
  )
}

function Detail({ d, views, all, added, onAdd, onOpen, onClose }: { d: Discovery; views: Record<string, number>; all: Discovery[]; added: boolean; onAdd: () => void; onOpen: (d: Discovery) => void; onClose: () => void }) {
  const [info, setInfo] = useState<PlaceInfo | null | undefined>()
  useEffect(() => {
    setInfo(undefined)
    const ac = new AbortController()
    placeInfo(d, ac.signal).then(setInfo, () => !ac.signal.aborted && setInfo(null))
    return () => ac.abort()
  }, [d])

  const v = info?.views || views[d.key]
  const tier = tierOf(v)
  // similar places close by that get less attention: the same kind of day out without the crowd
  const quieter = useMemo(() => {
    if (!tier || tier.level < 2) return []
    return all
      .filter((o) => o.key !== d.key && o.category === d.category && views[o.key] !== undefined && views[o.key] < (v ?? 0) / 3 && distanceKm(d, o) < 15)
      .sort((a, b) => distanceKm(d, a) - distanceKm(d, b))
      .slice(0, 3)
  }, [all, d, tier, v, views])

  return (
    <Sheet title={d.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {d.imageUrl && <img src={d.imageUrl.replace(/\/\d+px-/, '/800px-')} alt="" className="max-h-64 w-full rounded-2xl object-cover" loading="lazy" />}
        <p className="text-sm text-muted">{d.kind}{d.address ? ` · ${d.address}` : ''}</p>
        {info === undefined && <div className="h-20 animate-pulse rounded-2xl bg-surface2" />}
        {info?.extract && <p className="text-[15px] leading-relaxed">{info.extract}</p>}
        {info === null && <p className="text-sm text-muted">No write-up found for this one. Check the map link for photos and reviews.</p>}
        {tier && (
          <div className="rounded-2xl border border-line bg-surface2 p-4">
            <div className="mb-1 flex items-center gap-2 font-semibold">
              <span className={`h-2.5 w-2.5 rounded-full ${DOTS[tier.level]}`} /> {tier.label}
            </div>
            <p className="text-sm text-muted">{tier.advice}</p>
            <p className="mt-2 text-xs text-muted">About {Math.round(v!).toLocaleString('en-AU')} Wikipedia reads a month, which is a rough guide to how many visitors it draws.</p>
          </div>
        )}
        {quieter.length > 0 && (
          <div>
            <h3 className="mb-2 font-semibold">Quieter alternatives nearby</h3>
            <div className="flex flex-col gap-2">
              {quieter.map((o) => (
                <button key={o.key} className="flex items-center gap-3 rounded-2xl border border-line bg-surface2 p-2.5 text-left" onClick={() => onOpen(o)}>
                  <IdeaThumb idea={{ imageUrl: o.imageUrl, category: o.category }} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{o.name}</span>
                    <span className="block text-xs text-muted">{Math.round(distanceKm(d, o) * 10) / 10} km away · {tierOf(views[o.key])?.label}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary flex-1" disabled={added} onClick={onAdd}>
            <Icon name={added ? 'check' : 'plus'} className="h-4 w-4" /> {added ? 'In your ideas' : 'Add to ideas'}
          </button>
          <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${d.lat},${d.lon}`} target="_blank" rel="noreferrer">
            Map
          </a>
          {info?.url && (
            <a className="btn" href={info.url} target="_blank" rel="noreferrer">
              Wikipedia
            </a>
          )}
        </div>
      </div>
    </Sheet>
  )
}
