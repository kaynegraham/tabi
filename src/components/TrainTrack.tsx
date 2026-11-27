import { useEffect, useRef, useState } from 'react'
import maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTrip } from '../trip'
import { cached, remember, type Coords } from '../lib/geo'
import { searchPlaces } from '../lib/places'
import { loadStyle } from '../lib/mapStyle'
import { useOnline } from '../lib/useOnline'
import { directionsUrl, epochIn, kindOf, untilText } from '../lib/transport'
import Sheet from './Sheet'
import Icon from './Icon'
import type { Train } from '../types'

async function stationAt(name: string, lat?: number, lon?: number, signal?: AbortSignal): Promise<Coords | null> {
  if (lat !== undefined && lon !== undefined) return { lat, lon }
  const key = `tabi:station:${name.toLowerCase()}`
  const hit = cached<Coords | null>(key)
  if (hit) return hit
  const q = /station|terminal|stop|port|airport|駅/i.test(name) ? name : `${name} station`
  const found = (await searchPlaces(q, undefined, signal).catch(() => [])).find((p) => p.category !== 'food') ?? (await searchPlaces(name, undefined, signal).catch(() => []))[0]
  const at = found ? { lat: found.lat, lon: found.lon } : null
  if (at) remember(key, at)
  return at
}

const lerp = (a: Coords, b: Coords, t: number) => ({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t })

// Follows a booked train the way Google Maps follows a journey: the real railway lines on the map, the two stations, and a marker that
// moves along the trip using the timetable you saved. It is an estimate from the times, not live position from the operator.
export default function TrainTrack({ train: t, onClose }: { train: Train; onClose: () => void }) {
  const { trip } = useTrip()
  const online = useOnline()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const dot = useRef<maplibregl.Marker | null>(null)
  const [ends, setEnds] = useState<{ a: Coords; b: Coords } | null | undefined>()
  const [now, setNow] = useState(Date.now())

  const dep = t.time ? epochIn(trip.timezone, t.date, t.time) : 0
  let arr = t.arrive ? epochIn(trip.timezone, t.date, t.arrive) : dep + 3600_000
  if (arr <= dep) arr += 24 * 3600_000
  const progress = Math.max(0, Math.min(1, (now - dep) / (arr - dep)))
  const state = now < dep ? 'before' : now >= arr ? 'after' : 'during'

  useEffect(() => {
    const ac = new AbortController()
    Promise.all([stationAt(t.from, t.fromLat, t.fromLon, ac.signal), stationAt(t.to, t.toLat, t.toLon, ac.signal)]).then(([a, b]) => setEnds(a && b ? { a, b } : null))
    return () => ac.abort()
  }, [t.from, t.to, t.fromLat, t.fromLon, t.toLat, t.toLon])

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(id)
  }, [])

  // the map, with the railway lines drawn on top of the base map
  useEffect(() => {
    if (!ends || !box.current) return
    let cancelled = false
    loadStyle('dark', !online).then((style) => {
      if (cancelled || !box.current) return
      const m = new maplibregl.Map({ container: box.current, style, center: [(ends.a.lon + ends.b.lon) / 2, (ends.a.lat + ends.b.lat) / 2], zoom: 8, attributionControl: { compact: true } })
      map.current = m
      m.on('load', () => {
        m.addSource('rail', { type: 'raster', tiles: ['https://a.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenRailwayMap' })
        m.addLayer({ id: 'rail', type: 'raster', source: 'rail', paint: { 'raster-opacity': 0.95 } })
        m.addSource('leg', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[ends.a.lon, ends.a.lat], [ends.b.lon, ends.b.lat]] } } })
        m.addLayer({ id: 'leg', type: 'line', source: 'leg', paint: { 'line-color': '#ff5a36', 'line-width': 2, 'line-opacity': 0.4, 'line-dasharray': [2, 2] } })
        m.fitBounds([[Math.min(ends.a.lon, ends.b.lon), Math.min(ends.a.lat, ends.b.lat)], [Math.max(ends.a.lon, ends.b.lon), Math.max(ends.a.lat, ends.b.lat)]], { padding: 50, duration: 0, maxZoom: 12 })
      })
      const end = (label: string, c: Coords) => {
        const el = document.createElement('div')
        el.style.cssText = 'width:14px;height:14px;border-radius:50%;background:#fff;border:3px solid #ff5a36;box-shadow:0 2px 6px rgba(0,0,0,.6)'
        el.title = label
        new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(m)
      }
      end(t.from, ends.a)
      end(t.to, ends.b)
      const tr = document.createElement('div')
      tr.style.cssText = 'width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#ff5a36,#ff8a4c);border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 0 0 6px rgba(255,90,54,.3),0 3px 10px rgba(0,0,0,.6)'
      tr.textContent = kindOf(t).icon
      const at = lerp(ends.a, ends.b, state === 'before' ? 0 : state === 'after' ? 1 : progress)
      dot.current = new maplibregl.Marker({ element: tr }).setLngLat([at.lon, at.lat]).addTo(m)
    })
    return () => {
      cancelled = true
      map.current?.remove()
      map.current = null
      dot.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ends, online])

  // the marker follows the clock
  useEffect(() => {
    if (!ends || !dot.current) return
    const at = lerp(ends.a, ends.b, progress)
    dot.current.setLngLat([at.lon, at.lat])
  }, [ends, progress])

  const status =
    state === 'before'
      ? `Departs in ${untilText(dep - now)}${t.platform ? ` · platform ${t.platform}` : ''}`
      : state === 'during'
        ? `On the way · ${Math.round(progress * 100)}% · arrives in ${untilText(arr - now)}`
        : 'Arrived'

  return (
    <Sheet title={`${t.from} → ${t.to}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className={`rounded-2xl px-4 py-3 text-sm font-semibold ${state === 'during' ? 'bg-accent/15 text-accent' : 'bg-surface2'}`}>
          {kindOf(t).icon} {t.time ? status : 'Add a departure time to follow this trip'}
        </div>
        {ends === undefined && <div className="h-64 animate-pulse rounded-2xl bg-surface2" />}
        {ends === null && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm text-muted">Could not find both stations on the map. Pick them from the suggestions when you edit this booking and the line will show here.</p>}
        {ends && <div ref={box} className="h-64 overflow-hidden rounded-2xl border border-line bg-surface2" />}
        {ends && <p className="text-xs text-muted">Railway lines from OpenRailwayMap. The marker moves along the trip using your saved times, so it is an estimate and not the train’s live position.</p>}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {[
            ['Departs', t.time || '–'],
            ['Arrives', t.arrive || '–'],
            ['Seats', t.seats || '–'],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-surface2 px-2 py-2">
              <div className="text-muted">{l}</div>
              <div className="truncate font-semibold">{v}</div>
            </div>
          ))}
        </div>
        {(t.line || t.ref) && <p className="text-sm text-muted">{[t.line, t.ref && `Booking ${t.ref}`].filter(Boolean).join(' · ')}</p>}
        <a className="btn" href={directionsUrl(t)} target="_blank" rel="noreferrer">
          <Icon name="route" className="h-4 w-4" /> Live times in Google Maps
        </a>
      </div>
    </Sheet>
  )
}
