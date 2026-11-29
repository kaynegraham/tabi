import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTrip } from '../trip'
import { category, priority } from '../lib/constants'
import { diffDays, fmtDay, fmtRange } from '../lib/dates'
import { itemsOn, nextOrder } from '../lib/schedule'
import { scheduleIdea } from '../lib/db'
import { findStay } from '../lib/places'
import { locateIdeas } from '../lib/locate'
import { loadSatellite, loadStyle, type MapKind, type MapTheme } from '../lib/mapStyle'
import { useDark } from '../lib/theme'
import { mapsLink, searchUrl } from '../lib/maps'
import { useOnline } from '../lib/useOnline'
import { usePhotos } from '../lib/usePhotos'
import { toast } from '../lib/toast'
import { cached, distanceKm, remember } from '../lib/geo'
import DayPicker from '../components/DayPicker'
import IdeaForm from '../components/IdeaForm'
import Icon from '../components/Icon'
import IdeaThumb from '../components/IdeaThumb'
import PlaceCard, { usePlaceCardLabel } from '../components/PlaceCard'
import PhotoViewer from '../components/PhotoViewer'
import { makePin, pickLabels, setLabel, type PinSpec } from '../lib/mapPins'
import TripFlyover from '../components/TripFlyover'
import HereSheet from '../components/HereSheet'
import type { Coords } from '../lib/geo'
import type { Idea } from '../types'

type Show = 'all' | 'pool' | 'planned'

const ring = { must: '#f0473a', keen: '#fbbf24', maybe: '#7c8798' }
// bigger pins for the things we most want to do
const small = typeof window !== 'undefined' && window.innerWidth < 640
const pinSize = small ? { must: 38, keen: 31, maybe: 25 } : { must: 46, keen: 36, maybe: 28 }
const KIND_KEY = 'tabi:map-kind'

const useTheme = (): MapTheme => (useDark() ? 'dark' : 'light')

const node = (html: string, css: string) => {
  const d = document.createElement('div')
  d.innerHTML = html
  d.style.cssText = css
  return d
}

// One place you are staying, which may cover several stops (a Tokyo hotel kept across a side trip).
interface Hotel {
  name: string
  at: Coords
  city: string
  address?: string
  bookingRef?: string
  from: string
  to: string
  nights: number
}

const EMPTY = { type: 'FeatureCollection', features: [] } as const

export default function MapPage() {
  const { trip, ideas, days, stopsFull, cities, cityOn } = useTrip()
  const card = usePlaceCardLabel()
  const online = useOnline()
  const theme = useTheme()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  // markers stay alive between updates so zooming only fades names in and out instead of rebuilding every pin
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; sig: string; el: HTMLElement; onClick?: () => void }>())
  const stack = useRef<HTMLDivElement>(null)
  const routeLine = useRef<number[][]>([])
  const fitted = useRef('')
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(10)
  const [error, setError] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [day, setDay] = useState('')
  const [kindPref, setKindPref] = useState<MapKind>(() => cached<MapKind>(KIND_KEY) ?? 'map')
  const [tilt, setTilt] = useState(false)
  const [withPhotos, setWithPhotos] = useState(false)
  const [preview, setPreview] = useState(false)
  const [here, setHere] = useState(false)
  // pins you have tapped, in the order you tapped them: `i:<idea id>` or `h:<hotel name>`
  const [picked, setPicked] = useState<string[]>([])
  const [viewer, setViewer] = useState<number | null>(null)
  const [scheduling, setScheduling] = useState<Idea | null>(null)
  const [editing, setEditing] = useState<Idea | null>(null)
  const [hotels, setHotels] = useState<Hotel[]>([])
  const [japanese, setJapanese] = useState<Hotel | null>(null)
  const [params, setParams] = useSearchParams()
  const [locating, setLocating] = useState('')
  const { photos } = usePhotos(trip.id, withPhotos)

  const kind: MapKind = online || kindPref !== 'satellite' ? kindPref : 'map'
  const styleKey = `${kind}:${theme}:${online}`

  const pinned = useMemo(() => ideas.filter((i) => i.lat !== undefined && i.lon !== undefined), [ideas])
  const missing = ideas.length - pinned.length
  const visible = useMemo(
    () =>
      pinned.filter((i) => {
        if (day) return i.scheduledDay === day
        if (show === 'pool') return !i.scheduledDay
        if (show === 'planned') return Boolean(i.scheduledDay)
        return true
      }),
    [pinned, show, day],
  )
  const route = useMemo(() => (day ? itemsOn(ideas, day).filter((i) => i.lat !== undefined && i.lon !== undefined) : []), [ideas, day])
  const geoPhotos = useMemo(() => (withPhotos ? photos.filter((p) => p.lat !== undefined && p.lon !== undefined && (!day || (!p.undated && p.day === day))) : []), [withPhotos, photos, day])

  const stayKey = stopsFull.map((s) => `${s.accommodation}|${s.address}|${s.city}|${s.bookingRef}|${s.startDate}|${s.endDate}`).join(',')
  useEffect(() => {
    let alive = true
    ;(async () => {
      const found: Hotel[] = []
      const seen = new Set<string>()
      for (const s of stopsFull) {
        if (!s.accommodation || seen.has(s.accommodation)) continue
        seen.add(s.accommodation)
        const same = stopsFull.filter((o) => o.accommodation === s.accommodation)
        const at = await findStay(s.accommodation, s.address, s.city).catch(() => null)
        if (at) {
          found.push({
            name: s.accommodation,
            at,
            city: s.city,
            address: s.address,
            bookingRef: s.bookingRef,
            from: same.map((o) => o.startDate).sort()[0],
            to: same.map((o) => o.endDate).sort().reverse()[0],
            nights: same.reduce((n, o) => n + diffDays(o.startDate, o.endDate), 0),
          })
        }
      }
      if (alive) setHotels(found)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stayKey])

  const styleFor = useCallback((k: MapKind, t: MapTheme, on: boolean) => (k === 'satellite' ? loadSatellite(!on) : loadStyle(k === 'street' ? 'street' : t, !on)), [])

  // the path layer lives in the style, so it is put back whenever the style changes
  const drawRoute = useCallback(() => {
    const m = map.current
    if (!m || !m.isStyleLoaded()) return
    if (!m.getSource('day-route')) {
      m.addSource('day-route', { type: 'geojson', data: EMPTY })
      m.addLayer({ id: 'day-route-casing', type: 'line', source: 'day-route', paint: { 'line-color': '#000', 'line-width': 7, 'line-opacity': 0.35 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
      m.addLayer({ id: 'day-route', type: 'line', source: 'day-route', paint: { 'line-color': '#f0473a', 'line-width': 4 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
    }
    const line = routeLine.current
    ;(m.getSource('day-route') as maplibregl.GeoJSONSource).setData(line.length > 1 ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] } : EMPTY)
  }, [])

  // create the map once
  useEffect(() => {
    let cancelled = false
    styleFor(kind, theme, online)
      .then((style) => {
        if (cancelled || !box.current) return
        const first = ideas.find((i) => i.lat !== undefined && i.lon !== undefined)
        const m = new maplibregl.Map({
          container: box.current,
          style,
          center: first ? [first.lon!, first.lat!] : [139.69, 35.68],
          zoom: first ? 11 : 9,
          maxPitch: 70,
          attributionControl: { compact: true },
        })
        m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
        m.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-right')
        m.on('click', () => setPicked([]))
        m.on('style.load', drawRoute)
        m.on('load', () => {
          // the credits start folded so they do not cover the pins; the (i) button opens them
          const credits = m.getContainer().querySelector('.maplibregl-ctrl-attrib')
          credits?.classList.remove('maplibregl-compact-show')
          credits?.removeAttribute('open')
          setZoom(Math.round(m.getZoom() * 2) / 2)
          setReady(true)
        })
        m.on('zoomend', () => setZoom(Math.round(m.getZoom() * 2) / 2))
        map.current = m
        const watch = new ResizeObserver(() => m.resize())
        watch.observe(box.current)
        ;(m as unknown as { _watch: ResizeObserver })._watch = watch
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      cancelled = true
      const m = map.current as (maplibregl.Map & { _watch?: ResizeObserver }) | null
      m?._watch?.disconnect()
      m?.remove()
      map.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // swap the base map when the type, theme or connection changes
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const m = map.current
    if (!m) return
    styleFor(kind, theme, online)
      .then((style) => m.setStyle(style, { diff: false }))
      .then(() => setError(''))
      .catch((e: Error) => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleKey])

  // markers
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const reg = markers.current
    const want = new Set<string>()
    // keep the marker for this key if nothing about its look changed, otherwise build it again
    const put = (key: string, sig: string, build: () => HTMLElement, at: Coords, onClick: (() => void) | undefined, z: number, anchor?: 'bottom') => {
      want.add(key)
      let e = reg.get(key)
      if (e && e.sig !== sig) {
        e.marker.remove()
        reg.delete(key)
        e = undefined
      }
      if (!e) {
        const el = build()
        const entry: { marker: maplibregl.Marker; sig: string; el: HTMLElement; onClick?: () => void } = { marker: new maplibregl.Marker({ element: el, anchor }).setLngLat([at.lon, at.lat]).addTo(m), sig, el }
        el.addEventListener('click', (ev) => (ev.stopPropagation(), entry.onClick?.()))
        reg.set(key, entry)
        e = entry
      }
      e.onClick = onClick
      e.el.style.zIndex = String(z)
      return e
    }

    geoPhotos.forEach((p, n) => {
      put(
        `p:${p.id}`,
        p.thumb,
        () => node('', `width:42px;height:42px;border-radius:12px;border:2px solid #fff;background:#222 url('${p.thumb.replace(/['"()\\]/g, '')}') center/cover;box-shadow:0 2px 8px rgba(0,0,0,.6);cursor:pointer`),
        { lat: p.lat!, lon: p.lon! },
        () => setViewer(n),
        2,
      )
    })
    // nearby pins merge into a numbered bubble until you zoom in, so a busy city stays readable
    const cells = new Map<string, Idea[]>()
    const free: Idea[] = []
    visible.forEach((i) => {
      // zoomed out, everything bunches into numbered bubbles; a day's route and anything you have tapped stay as pins
      if (zoom >= 12.5 || day || picked.includes(`i:${i.id}`)) return free.push(i)
      // a fixed grid on the world, sized to about 60 screen pixels so bubbles never sit on top of each other, and it does not reshuffle while you pan
      const cell = (360 / 2 ** zoom) * (60 / 256)
      const k = `${Math.floor(i.lon! / cell)}:${Math.floor(i.lat! / cell)}`
      cells.set(k, [...(cells.get(k) ?? []), i])
    })
    const bubbles: { lat: number; lon: number; r: number }[] = []
    cells.forEach((group, cellKey) => {
      if (group.length === 1) return free.push(group[0])
      const top = group.reduce((a, b) => (priority(b.priority).rank < priority(a.priority).rank ? b : a))
      const lat = group.reduce((s, g) => s + g.lat!, 0) / group.length
      const lon = group.reduce((s, g) => s + g.lon!, 0) / group.length
      const size = 38 + Math.min(14, group.length * 2)
      bubbles.push({ lat, lon, r: size / 2 + 2 })
      put(
        `b:${cellKey}:${group.map((g) => g.id).join(',')}`,
        `${size}:${top.priority}`,
        () => node(`<b style="color:#fff;font:700 15px Inter,sans-serif">${group.length}</b>`, `width:${size}px;height:${size}px;border-radius:50%;background:${ring[top.priority]};border:3px solid #fff;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.6)`),
        { lat, lon },
        () => {
          const b = group.reduce((bb, g) => bb.extend([g.lon!, g.lat!]), new maplibregl.LngLatBounds([group[0].lon!, group[0].lat!], [group[0].lon!, group[0].lat!]))
          m.fitBounds(b, { padding: { top: 90, bottom: 130, left: 210, right: 90 }, maxZoom: 16, duration: 600 })
        },
        3,
      )
    })

    // pins with their names, Google Maps style; names that would collide stay hidden until you point at or tap the pin
    const specs: (PinSpec & { onClick: () => void; z: number })[] = []
    hotels.forEach((h) => {
      const key = `h:${h.name}`
      const on = picked.includes(key)
      specs.push({ key, lat: h.at.lat, lon: h.at.lon, title: h.name, icon: '🛏️', color: '#0f9d8a', size: 34, rank: on ? 0 : 1.5, on, hotel: true, onClick: () => toggle(key), z: on ? 7 : 5 })
    })
    free.forEach((i) => {
      const order = day ? route.indexOf(i) + 1 : 0
      const on = picked.includes(`i:${i.id}`)
      specs.push({
        key: `i:${i.id}`,
        lat: i.lat!,
        lon: i.lon!,
        title: i.title,
        icon: order ? String(order) : category(i.category).icon,
        color: ring[i.priority],
        size: pinSize[i.priority],
        rank: on ? 0 : i.priority === 'must' ? 1 : i.priority === 'keen' ? 2 : 3,
        on,
        done: i.done,
        onClick: () => toggle(`i:${i.id}`),
        z: on ? 6 : i.priority === 'must' ? 4 : i.priority === 'keen' ? 3 : 2,
      })
    })
    const light = kind !== 'satellite'
    const named = pickLabels(m, specs, bubbles, zoom)
    specs.forEach((sp) => {
      const e = put(sp.key, JSON.stringify([sp.title, sp.icon, sp.color, sp.size, sp.on, sp.done, sp.hotel, light]), () => makePin(sp, named.has(sp.key), light), sp, sp.onClick, sp.z, 'bottom')
      setLabel(e.el, named.has(sp.key), named.get(sp.key))
    })
    reg.forEach((e, k) => {
      if (want.has(k)) return
      e.marker.remove()
      reg.delete(k)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, visible, hotels, geoPhotos, day, picked, zoom, kind, theme])

  // the day's path
  useEffect(() => {
    routeLine.current = route.map((i) => [i.lon!, i.lat!])
    if (ready) drawRoute()
  }, [route, ready, drawRoute])

  // frame the pins when the filter changes or the first ones arrive, not on every edit
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const all = [...visible.map((i) => [i.lon!, i.lat!]), ...geoPhotos.map((p) => [p.lon!, p.lat!]), ...(day ? [] : hotels.map((h) => [h.at.lon, h.at.lat]))]
    // one far-off pin should not zoom the whole map out: frame the main group and let "Everything" reach the rest
    const mid = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)]
    const centre = all.length ? { lon: mid(all.map((p) => p[0])), lat: mid(all.map((p) => p[1])) } : null
    const near = centre ? all.filter((p) => distanceKm(centre, { lat: p[1], lon: p[0] }) < 120) : all
    const pts = near.length >= Math.ceil(all.length / 2) ? near : all
    const key = `${show}|${day}|${pts.length > 0}`
    if (pts.length === 0 || fitted.current === key) return
    fitted.current = key
    const b = pts.reduce((bb, p) => bb.extend(p as [number, number]), new maplibregl.LngLatBounds(pts[0] as [number, number], pts[0] as [number, number]))
    m.fitBounds(b, { padding: { top: 80, bottom: 110, left: 60, right: 90 }, maxZoom: 15, duration: 600 })
  }, [ready, visible, geoPhotos, hotels, show, day])

  // a hotel link from the calendar or a day opens that hotel here
  const want = params.get('stay')
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !want) return
    const h = hotels.find((x) => x.name.toLowerCase() === want.toLowerCase())
    if (!h) return
    setPicked([`h:${h.name}`])
    setParams({}, { replace: true })
    m.flyTo({ center: [h.at.lon, h.at.lat], zoom: Math.max(m.getZoom(), 15), duration: 800 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, hotels, want])

  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))
  const chosen = picked.flatMap((k): { key: string; idea?: Idea; hotel?: Hotel }[] => {
    const idea = ideas.find((i) => `i:${i.id}` === k)
    if (idea) return [{ key: k, idea }]
    const hotel = hotels.find((h) => `h:${h.name}` === k)
    return hotel ? [{ key: k, hotel }] : []
  })

  // bring the newest card into view when another pin is added
  useEffect(() => {
    stack.current?.scrollTo({ top: stack.current.scrollHeight, behavior: 'smooth' })
  }, [chosen.length])

  const choose = (k: MapKind) => {
    setKindPref(k)
    remember(KIND_KEY, k)
  }

  const toggleTilt = () => {
    const m = map.current
    if (!m) return
    const on = !tilt
    setTilt(on)
    m.easeTo({ pitch: on ? 62 : 0, bearing: on ? m.getBearing() || -20 : 0, zoom: on ? Math.max(m.getZoom(), 14.6) : m.getZoom(), duration: 900 })
  }

  const frameAll = () => {
    const m = map.current
    const pts = [...pinned.map((i) => [i.lon!, i.lat!]), ...hotels.map((h) => [h.at.lon, h.at.lat])]
    if (!m || pts.length === 0) return
    const b = pts.reduce((bb, p) => bb.extend(p as [number, number]), new maplibregl.LngLatBounds(pts[0] as [number, number], pts[0] as [number, number]))
    m.fitBounds(b, { padding: { top: 80, bottom: 110, left: 60, right: 90 }, duration: 700 })
  }

  const jump = (city: string) => {
    const m = map.current
    const pts = pinned.filter((i) => i.city === city)
    if (!m || pts.length === 0) return
    const b = pts.reduce((bb, p) => bb.extend([p.lon!, p.lat!]), new maplibregl.LngLatBounds([pts[0].lon!, pts[0].lat!], [pts[0].lon!, pts[0].lat!]))
    m.fitBounds(b, { padding: 70, maxZoom: 14, duration: 700 })
  }

  const find = async () => {
    const todo = ideas.filter((i) => i.lat === undefined || i.lon === undefined)
    setLocating(`0 of ${todo.length}`)
    const n = await locateIdeas(trip.id, todo, (d, t) => setLocating(`${d} of ${t}`))
    setLocating('')
    toast(n ? `Found ${n} ${n === 1 ? 'location' : 'locations'}` : 'No matches found. Add places from search or Discover instead.', n ? 'ok' : 'error')
  }

  const pill = (on: boolean) => `min-h-8 rounded-lg px-2.5 text-xs font-semibold transition lg:min-h-9 lg:rounded-xl lg:px-3 lg:text-sm ${on ? 'bg-fg text-bg' : 'text-fg'}`

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-2xl border border-line bg-surface p-1">
          {(['all', 'pool', 'planned'] as const).map((s) => (
            <button key={s} className={`min-h-9 rounded-xl px-3.5 text-sm font-semibold capitalize transition ${!day && show === s ? 'bg-surface3 text-fg' : 'text-muted'}`} onClick={() => (setDay(''), setShow(s))}>
              {s === 'pool' ? 'Ideas' : s}
            </button>
          ))}
        </div>
        <select className="input min-h-10 w-auto py-0 text-sm" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Show one day">
          <option value="">Whole trip</option>
          {days.map((d) => (
            <option key={d} value={d}>
              {fmtDay(d)}
              {cityOn(d) ? ` · ${cityOn(d)}` : ''}
            </option>
          ))}
        </select>
        {cities.length > 1 && (
          <div className="scroll-x min-w-0 flex-1">
            <button className="chip" onClick={() => frameAll()}>
              Everything
            </button>
            {cities.map((c) => (
              <button key={c} className="chip" onClick={() => jump(c)}>
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {missing > 0 && (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface2 px-4 py-2.5 text-sm">
          <span className="min-w-0 flex-1">
            {missing} {missing === 1 ? 'idea has' : 'ideas have'} no pin yet
          </span>
          <button className="btn btn-sm shrink-0" disabled={Boolean(locating) || !online} onClick={find}>
            {locating ? `Looking… ${locating}` : 'Find locations'}
          </button>
        </div>
      )}
      {error && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm text-accent">{error}</p>}

      <div className="relative">
        <div ref={box} className="h-[68dvh] overflow-hidden rounded-3xl border border-line bg-surface2 lg:h-[calc(100dvh-14rem)]" />

        <div className="glass absolute top-2.5 left-2.5 flex gap-0.5 rounded-xl border border-line p-0.5 lg:top-3 lg:left-3 lg:gap-1 lg:rounded-2xl lg:p-1">
          <button className={pill(kind === 'map')} onClick={() => choose('map')} aria-pressed={kind === 'map'}>
            {theme === 'dark' ? 'Ink' : 'Paper'}
          </button>
          <button className={pill(kind === 'street')} onClick={() => choose('street')} aria-pressed={kind === 'street'}>
            Street
          </button>
          <button className={`${pill(kind === 'satellite')} disabled:opacity-40`} disabled={!online} onClick={() => choose('satellite')}>
            Satellite
          </button>
          <button className={pill(tilt)} onClick={toggleTilt}>
            3D
          </button>
          <button className={pill(withPhotos)} onClick={() => setWithPhotos(!withPhotos)}>
            Photos{withPhotos && geoPhotos.length ? ` ${geoPhotos.length}` : ''}
          </button>
        </div>

        {chosen.length === 0 && (
          <div className="absolute bottom-14 left-2.5 z-10 flex gap-2 lg:bottom-12 lg:left-3">
            <button className="btn btn-primary shadow-2xl" onClick={() => setPreview(true)}>
              ▶ Preview trip
            </button>
            <button className="btn border-fg/15 bg-surface font-semibold shadow-2xl" onClick={() => setHere(true)} aria-label="I am here: drop a pin where I am">
              <Icon name="pin" className="h-4 w-4 text-accent" /> I am here
            </button>
          </div>
        )}

        {!online && <span className="absolute top-3 right-14 rounded-full bg-keen px-3 py-1 text-xs font-semibold text-black">Offline</span>}
        {ready && visible.length === 0 && geoPhotos.length === 0 && pinned.length > 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-fit -translate-y-1/2 rounded-2xl bg-bg/85 px-4 py-2 text-sm text-muted backdrop-blur">Nothing to show for this filter</p>
        )}

        {chosen.length > 0 && (
          <div ref={stack} className="absolute inset-x-3 bottom-8 flex max-h-[68%] flex-col gap-2 overflow-y-auto overscroll-contain lg:inset-x-auto lg:right-3 lg:bottom-9 lg:w-96">
            {chosen.length > 1 && (
              <div className="glass flex shrink-0 items-center justify-between rounded-2xl border border-line py-1 pr-1 pl-4 text-sm">
                <span className="font-semibold">{chosen.length} selected</span>
                <button className="btn btn-sm btn-ghost" onClick={() => setPicked([])}>
                  Clear all
                </button>
              </div>
            )}
            {chosen.map(({ key, idea, hotel }) =>
              hotel ? (
                <div key={key} className="shrink-0 rounded-3xl border border-line bg-surface p-3 shadow-2xl">
                  <div className="flex items-center gap-3">
                    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-surface2 text-muted">
                      <Icon name="bed" className="h-6 w-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{hotel.name}</div>
                      <div className="truncate text-xs text-muted">
                        {hotel.city} · {hotel.nights === 0 ? 'Day trip' : `${hotel.nights} ${hotel.nights === 1 ? 'night' : 'nights'}`}
                      </div>
                      <div className="truncate text-xs text-muted">{fmtRange(hotel.from, hotel.to)}</div>
                    </div>
                    <button className="btn btn-icon btn-sm" onClick={() => toggle(key)} aria-label="Close">
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  </div>
                  {(hotel.address || hotel.bookingRef) && (
                    <div className="mt-2 flex flex-col gap-0.5 px-1 text-sm">
                      {hotel.address && <span className="text-muted">{hotel.address}</span>}
                      {hotel.bookingRef && (
                        <span className="text-muted">
                          Booking reference <span className="font-mono text-fg">{hotel.bookingRef}</span>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <a className="btn btn-sm" href={searchUrl([hotel.name, hotel.address, hotel.city].filter(Boolean).join(', '))} target="_blank" rel="noreferrer">
                      <Icon name="pin" className="h-4 w-4" /> Maps
                    </a>
                    {card && (
                      <button className="btn btn-sm" onClick={() => setJapanese(hotel)} aria-label={`${card.short}: ${card.label.toLowerCase()}`}>
                        {card.short}
                      </button>
                    )}
                    <Link className="btn btn-sm" to={`/t/${trip.id}/route`}>
                      <Icon name="edit" className="h-4 w-4" /> Edit stay
                    </Link>
                  </div>
                </div>
              ) : (
                idea && (
                  <div key={key} className="shrink-0 rounded-3xl border border-line bg-surface p-3 shadow-2xl">
                    <div className="flex items-center gap-3">
                      <IdeaThumb idea={idea} size={52} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{idea.title}</div>
                        <div className="truncate text-xs text-muted">
                          {idea.city} · {category(idea.category).label} · {priority(idea.priority).label}
                          {idea.scheduledDay && ` · ${fmtDay(idea.scheduledDay)}`}
                        </div>
                      </div>
                      <button className="btn btn-icon btn-sm" onClick={() => toggle(key)} aria-label="Close">
                        <Icon name="close" className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <a className="btn btn-sm" href={mapsLink(idea)} target="_blank" rel="noreferrer">
                        <Icon name="pin" className="h-4 w-4" /> Maps
                      </a>
                      <button className="btn btn-sm" onClick={() => setScheduling(idea)}>
                        <Icon name="calendar" className="h-4 w-4" /> {idea.scheduledDay ? 'Move' : 'Add to day'}
                      </button>
                      <button className="btn btn-sm" onClick={() => setEditing(idea)}>
                        <Icon name="edit" className="h-4 w-4" /> Edit
                      </button>
                    </div>
                  </div>
                )
              ),
            )}
          </div>
        )}
      </div>

      {here && <HereSheet onClose={() => setHere(false)} />}
      {preview && <TripFlyover hotels={hotels} onClose={() => setPreview(false)} />}
      {scheduling && (
        <DayPicker
          title="Add to day"
          city={scheduling.city}
          current={scheduling.scheduledDay}
          onPick={(d) => {
            scheduleIdea(trip.id, scheduling.id, d, nextOrder(ideas, d))
            setPicked((p) => p.filter((k) => k !== `i:${scheduling.id}`))
          }}
          onClose={() => setScheduling(null)}
        />
      )}
      {editing && <IdeaForm idea={editing} onClose={() => setEditing(null)} />}
      {japanese && <PlaceCard name={japanese.name} lat={japanese.at.lat} lon={japanese.at.lon} onClose={() => setJapanese(null)} />}
      {viewer !== null && <PhotoViewer photos={geoPhotos} index={Math.min(viewer, geoPhotos.length - 1)} onIndex={setViewer} onClose={() => setViewer(null)} />}
    </div>
  )
}
