import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import { loadStyle } from '../lib/mapStyle'
import { useOnline } from '../lib/useOnline'
import { fmtDay } from '../lib/dates'
import type { Photo } from '../types'

const MAX_PINS = 90

type Point = { coordinates: [number, number] }

// Every photo that has a place, as little pictures on the map. Photos close together fold into one pin with a count; zoom in or tap it to open them out.
export default function PhotoMap({ photos, onOpen }: { photos: Photo[]; onOpen: (p: Photo) => void }) {
  const all = useMemo(() => photos.filter((p) => p.lat !== undefined && p.lon !== undefined), [photos])
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])
  const days = useMemo(() => [...new Set(all.filter((p) => !p.undated).map((p) => p.day))].sort(), [all])
  const [day, setDay] = useState('')
  const geo = useMemo(() => (day ? all.filter((p) => !p.undated && p.day === day) : all), [all, day])
  const [loaded, setLoaded] = useState(0)
  const online = useOnline()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pins = useRef(new Map<string, maplibregl.Marker>())
  const open = useRef(onOpen)
  open.current = onOpen
  const [error, setError] = useState('')

  useEffect(() => {
    if (!all.length || !box.current) return
    let gone = false
    const dark = matchMedia('(prefers-color-scheme: dark)').matches
    loadStyle(dark ? 'dark' : 'light', !online)
      .then((style) => {
        if (gone || !box.current) return
        const m = new maplibregl.Map({ container: box.current, style, center: [all[0].lon!, all[0].lat!], zoom: 5, attributionControl: { compact: true } })
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
        map.current = m

        const pin = (id: string, at: [number, number], thumb: string, count: number, onClick: () => void) => {
          const old = pins.current.get(id)
          if (old) return old
          const el = document.createElement('div')
          el.style.cursor = 'pointer'
          const inner = document.createElement('div')
          inner.className = 'relative h-14 w-14 overflow-hidden rounded-2xl border-2 border-white bg-surface2 shadow-lg'
          if (thumb) {
            const img = document.createElement('img')
            img.src = thumb
            img.className = 'h-full w-full object-cover'
            inner.appendChild(img)
          }
          if (count > 1) {
            const badge = document.createElement('span')
            badge.textContent = count > 999 ? '999+' : String(count)
            badge.className = 'absolute right-0 bottom-0 rounded-tl-lg bg-black/75 px-1.5 text-xs font-bold text-white'
            inner.appendChild(badge)
          }
          el.appendChild(inner)
          el.addEventListener('click', (e) => (e.stopPropagation(), onClick()))
          const marker = new maplibregl.Marker({ element: el }).setLngLat(at).addTo(m)
          pins.current.set(id, marker)
          return marker
        }

        const refresh = async () => {
          if (!m.getSource('photos')) return
          const bounds = m.getBounds()
          const seen = new Map<string, ReturnType<typeof m.querySourceFeatures>[number]>()
          for (const f of m.querySourceFeatures('photos')) {
            const [lon, lat] = (f.geometry as unknown as Point).coordinates
            if (!bounds.contains([lon, lat])) continue
            const id = f.properties?.cluster ? `c${f.properties.cluster_id}` : `p${f.properties?.id}`
            if (!seen.has(id)) seen.set(id, f)
          }
          const wanted = [...seen].slice(0, MAX_PINS)
          const keep = new Set(wanted.map(([id]) => id))
          for (const [id, marker] of pins.current) {
            if (!keep.has(id)) {
              marker.remove()
              pins.current.delete(id)
            }
          }
          const src = m.getSource('photos') as maplibregl.GeoJSONSource
          for (const [id, f] of wanted) {
            if (pins.current.has(id)) continue
            const at = (f.geometry as unknown as Point).coordinates as [number, number]
            if (f.properties?.cluster) {
              const cid = Number(f.properties.cluster_id)
              const leaf = (await src.getClusterLeaves(cid, 1, 0).catch(() => []))[0]
              pin(id, at, byId.get(String(leaf?.properties?.id))?.thumb ?? '', Number(f.properties.point_count), async () => {
                const z = await src.getClusterExpansionZoom(cid).catch(() => m.getZoom() + 2)
                m.easeTo({ center: at, zoom: z + 0.5 })
              })
            } else {
              const p = byId.get(String(f.properties?.id))
              if (p) pin(id, at, p.thumb, 1, () => open.current(p))
            }
          }
        }

        m.on('load', () => {
          m.addSource('photos', { type: 'geojson', cluster: true, clusterRadius: 60, clusterMaxZoom: 16, data: { type: 'FeatureCollection', features: [] } })
          // a layer nobody can see, so the map loads the source and can say what is in view
          m.addLayer({ id: 'photos-hidden', type: 'circle', source: 'photos', paint: { 'circle-radius': 1, 'circle-opacity': 0 } })
          m.addSource('trail', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
          m.addLayer({ id: 'trail-line', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff5a3c', 'line-width': 4, 'line-opacity': 0.85 } })
          m.on('moveend', refresh)
          m.on('sourcedata', (e) => e.sourceId === 'photos' && e.isSourceLoaded && refresh())
          setLoaded((n) => n + 1)
        })
      })
      .catch((e: Error) => setError(e.message))

    return () => {
      gone = true
      pins.current.forEach((p) => p.remove())
      pins.current.clear()
      map.current?.remove()
      map.current = null
    }
  }, [all, byId, online])

  // what is shown: all photos, or one day with the path between its photos in the order they were taken
  useEffect(() => {
    const m = map.current
    if (!m || !loaded || !m.getSource('photos')) return
    pins.current.forEach((p) => p.remove())
    pins.current.clear()
    ;(m.getSource('photos') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: geo.map((p) => ({ type: 'Feature', properties: { id: p.id }, geometry: { type: 'Point', coordinates: [p.lon!, p.lat!] } })) })
    const path = day ? [...geo].sort((a, b) => a.takenAt - b.takenAt).map((p) => [p.lon!, p.lat!]) : []
    ;(m.getSource('trail') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: path.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path } }] : [] })
    if (geo.length) {
      const b = new maplibregl.LngLatBounds()
      geo.forEach((p) => b.extend([p.lon!, p.lat!]))
      m.fitBounds(b, { padding: 80, maxZoom: 15, duration: 600 })
    }
  }, [geo, day, loaded])

  if (!all.length) return <div className="card p-8 text-center text-muted">None of these photos has a place yet. Photos taken on a phone usually carry one.</div>
  return (
    <div className="relative h-[68dvh] overflow-hidden rounded-3xl border border-line lg:h-[72dvh]">
      <div ref={box} className="h-full w-full" />
      {days.length > 1 && (
        <div className="scroll-x absolute inset-x-2 top-2 z-10">
          <button className="chip" data-on={!day} onClick={() => setDay('')}>
            All
          </button>
          {days.map((d) => (
            <button key={d} className="chip" data-on={day === d} onClick={() => setDay(day === d ? '' : d)}>
              {fmtDay(d)}
            </button>
          ))}
        </div>
      )}
      {error && <p className="absolute inset-x-3 top-3 rounded-xl bg-surface p-3 text-sm text-red-400">{error}</p>}
      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">{geo.length.toLocaleString()} photos with a place</span>
    </div>
  )
}
