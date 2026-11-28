import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from '../lib/maplibre'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTrip } from '../trip'
import { category, priority } from '../lib/constants'
import { diffDays, fmtDay } from '../lib/dates'
import { loadSatellite, loadStyle, type MapKind } from '../lib/mapStyle'
import { useOnline } from '../lib/useOnline'
import { usePhotos } from '../lib/usePhotos'
import { buildPlan, moveText, poseAt, timeOfDay, timeOfWaypoint, type Hotel, type Leg, type Pose } from '../lib/flyover'
import { weatherIcon } from '../lib/weather'
import { distanceKm, fmtDistance } from '../lib/geo'
import { kindOf } from '../lib/transport'
import { toast } from '../lib/toast'
import Icon from './Icon'
import IdeaThumb from './IdeaThumb'

const EMPTY = { type: 'FeatureCollection', features: [] } as const
const SPEEDS = [0.5, 1, 2, 4]
const MODE_ICON = { walk: '🚶', transit: '🚇', long: '🚄', stay: '📍', day: '🗓️' } as const

const asLine = (coords: [number, number][]) =>
  coords.length > 1 ? ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } }] } as const) : EMPTY

const asPoints = (pts: { lon: number; lat: number; on?: number; hotel?: number }[]) =>
  ({ type: 'FeatureCollection', features: pts.map((p) => ({ type: 'Feature', properties: { on: p.on ?? 0, hotel: p.hotel ?? 0 }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })) }) as const

const turn = (from: number, to: number) => from + ((((to - from) % 360) + 540) % 360 - 180)

// A cinematic run through the plan before you go: the camera follows a runner from stop to stop, a trail fills in behind it,
// booked trains and flights ride along, and your photos surface where they were taken.
export default function TripFlyover({ hotels, onClose }: { hotels: Hotel[]; onClose: () => void }) {
  const { trip, days, ideas, trains, flights, weatherOn } = useTrip()
  const online = useOnline()
  const { photos } = usePhotos(trip.id, true)
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const runner = useRef<{ icon: HTMLSpanElement; marker: maplibregl.Marker } | null>(null)
  const dots = useRef<HTMLElement[]>([])
  const rec = useRef<MediaRecorder | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const topBar = useRef<HTMLDivElement>(null)
  const bottomBar = useRef<HTMLDivElement>(null)
  const pad = useRef({ top: 0, bottom: 0 })
  const [more, setMore] = useState(false)

  const legs = useMemo<Leg[]>(
    () => [
      ...trains.map((t) => ({ date: t.date, from: t.from, to: t.to, icon: kindOf(t).icon, text: t.line || `${kindOf(t).label} ${t.from} to ${t.to}`, sub: [t.time && `${t.time}${t.arrive ? ` to ${t.arrive}` : ''}`, t.seats && `seats ${t.seats}`].filter(Boolean).join(' · ') })),
      ...flights.map((f) => ({ date: f.date, from: f.fromCity ?? f.fromIata ?? '', to: f.toCity ?? f.toIata ?? '', icon: '✈️', text: `${f.number} ${f.fromIata ?? ''} to ${f.toIata ?? ''}`.trim(), sub: '' })),
    ],
    [trains, flights],
  )
  const plan = useMemo(() => buildPlan(days, ideas, hotels, legs), [days, ideas, hotels, legs])
  const all = useMemo(() => {
    const pts: [number, number][] = []
    const start: number[] = []
    plan.beats.forEach((b) => {
      start.push(pts.length)
      if (b.kind === 'move') pts.push(...b.move.line)
    })
    return { pts, start }
  }, [plan])

  const [ready, setReady] = useState(false)
  const [intro, setIntro] = useState(true)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [follow, setFollow] = useState(true)
  const [kind, setKind] = useState<MapKind>('satellite')
  const [done, setDone] = useState(false)
  const [pose, setPose] = useState<Pose | null>(null)
  const [t, setT] = useState(0)
  const [auto, setAuto] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const [recording, setRecording] = useState(false)
  const [video, setVideo] = useState<{ url: string; type: string } | null>(null)
  const live = useRef({ t: 0, playing: false, speed: 1, follow: true, intro: true, passed: -1, manual: false, beat: -1 })
  live.current.playing = playing
  live.current.speed = speed
  live.current.follow = follow
  live.current.intro = intro
  live.current.manual = !auto

  const stops = plan.waypoints.filter((w) => !w.hotel)
  const cities = new Set(stops.map((w) => w.city).filter(Boolean)).size
  const planDays = [...new Set(plan.waypoints.map((w) => w.day))]

  // the map, made once
  useEffect(() => {
    let cancelled = false
    ;(kind === 'satellite' && online ? loadSatellite(false) : loadStyle('dark', !online)).then((style) => {
      if (cancelled || !box.current) return
      const first = plan.waypoints[0]
      const m = new maplibregl.Map({ container: box.current, style, center: first ? [first.lon, first.lat] : [139.7, 35.68], zoom: 9, pitch: 40, maxPitch: 75, attributionControl: { compact: true } })
      m.on('load', () => {
        // the credits start folded so they do not sit on top of the controls; the (i) button opens them
        const credits = m.getContainer().querySelector('.maplibregl-ctrl-attrib')
        credits?.classList.remove('maplibregl-compact-show')
        credits?.removeAttribute('open')
        setReady(true)
      })
      m.on('dragstart', () => {
        if (live.current.follow && !live.current.intro) setFollow(false)
      })
      map.current = m
    })
    return () => {
      cancelled = true
      map.current?.remove()
      map.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // switch between the street map and satellite without losing the trail
  const firstKind = useRef(true)
  useEffect(() => {
    if (firstKind.current) {
      firstKind.current = false
      return
    }
    const m = map.current
    if (!m) return
    ;(kind === 'satellite' && online ? loadSatellite(false) : loadStyle('dark', !online)).then((style) => m.setStyle(style, { diff: false }))
  }, [kind, online])

  // the trail, stops and runner are drawn on the map itself (not as page elements) so a recording of the map includes them
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const layers = () => {
      if (m.getSource('fly-all')) return
      m.addSource('fly-all', { type: 'geojson', data: asLine(all.pts) })
      m.addSource('fly-done', { type: 'geojson', data: EMPTY })
      m.addSource('fly-stops', { type: 'geojson', data: asPoints(plan.waypoints.map((w) => ({ lon: w.lon, lat: w.lat, on: 0, hotel: w.hotel ? 1 : 0 }))) })
      m.addSource('fly-runner', { type: 'geojson', data: EMPTY })
      m.addLayer({ id: 'fly-all', type: 'line', source: 'fly-all', paint: { 'line-color': '#ffffff', 'line-opacity': 0.55, 'line-width': 3, 'line-dasharray': [1.2, 1.6] }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
      m.addLayer({ id: 'fly-glow', type: 'line', source: 'fly-done', paint: { 'line-color': '#ff6a3d', 'line-opacity': 0.35, 'line-width': 14, 'line-blur': 8 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
      m.addLayer({ id: 'fly-done', type: 'line', source: 'fly-done', paint: { 'line-color': '#ff5a36', 'line-width': 5 }, layout: { 'line-cap': 'round', 'line-join': 'round' } })
      m.addLayer({ id: 'fly-stops', type: 'circle', source: 'fly-stops', paint: { 'circle-radius': ['case', ['==', ['get', 'hotel'], 1], 8, 6], 'circle-color': ['case', ['==', ['get', 'on'], 1], '#ff5a36', '#1b1e25'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } })
      m.addLayer({ id: 'fly-runner-halo', type: 'circle', source: 'fly-runner', paint: { 'circle-radius': 20, 'circle-color': '#ff5a36', 'circle-opacity': 0.3 } })
      m.addLayer({ id: 'fly-runner', type: 'circle', source: 'fly-runner', paint: { 'circle-radius': 9, 'circle-color': '#ff5a36', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } })
      live.current.passed = -1
    }
    layers()
    m.on('style.load', layers)
    return () => {
      m.off('style.load', layers)
    }
  }, [ready, all, plan])

  const seek = (to: number) => {
    live.current.t = Math.max(0, Math.min(plan.duration - 1e-3, to))
    // landing on a stop by choice is not an arrival, so manual mode must not pause on it again
    live.current.beat = poseAt(plan, live.current.t)?.beat ?? -1
    setDone(false)
    setFollow(true)
  }

  // numbered stop buttons to tap, and the runner's emoji, as page elements on top of the drawn ones
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    dots.current.forEach((d) => d.parentElement?.remove())
    dots.current = []
    plan.waypoints.forEach((w, i) => {
      // the map positions the outer element, so the visible button inside is what gets scaled
      const wrap = document.createElement('div')
      const el = document.createElement('button')
      wrap.appendChild(el)
      el.type = 'button'
      el.style.cssText = `display:flex;align-items:center;justify-content:center;width:${w.hotel ? 30 : 26}px;height:${w.hotel ? 30 : 26}px;border-radius:50%;background:rgba(19,21,26,.9);border:2px solid #fff;color:#fff;font:700 12px Inter,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.5);transition:background .25s,scale .25s`
      el.textContent = w.hotel ? '🛏️' : String(w.n)
      el.setAttribute('aria-label', w.title)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        setIntro(false)
        seek(timeOfWaypoint(plan, i))
      })
      new maplibregl.Marker({ element: wrap }).setLngLat([w.lon, w.lat]).addTo(m)
      dots.current.push(el)
    })
    const el = document.createElement('div')
    el.style.cssText = 'width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#ff5a36,#ff8a4c);border:3px solid #fff;display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 0 0 8px rgba(255,90,54,.28),0 4px 16px rgba(0,0,0,.6);pointer-events:none'
    const icon = document.createElement('span')
    icon.textContent = '📍'
    el.appendChild(icon)
    const first = plan.waypoints[0]
    const marker = new maplibregl.Marker({ element: el }).setLngLat(first ? [first.lon, first.lat] : [139.7, 35.68]).addTo(m)
    runner.current = { icon, marker }
    return () => {
      marker.remove()
      dots.current.forEach((d) => d.parentElement?.remove())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, plan])

  // keep the action clear of the cards: the camera centres on the part of the map you can actually see
  useEffect(() => {
    const read = () => {
      pad.current = { top: (topBar.current?.getBoundingClientRect().bottom ?? 0) + 8, bottom: (bottomBar.current?.getBoundingClientRect().height ?? 0) + 8 }
    }
    read()
    const ro = new ResizeObserver(read)
    if (topBar.current) ro.observe(topBar.current)
    if (bottomBar.current) ro.observe(bottomBar.current)
    window.addEventListener('resize', read)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', read)
    }
  }, [])

  const overview = (duration = 900) => {
    const m = map.current
    if (!m || plan.waypoints.length === 0) return
    setFollow(false)
    const b = plan.waypoints.reduce((bb, w) => bb.extend([w.lon, w.lat]), new maplibregl.LngLatBounds([plan.waypoints[0].lon, plan.waypoints[0].lat], [plan.waypoints[0].lon, plan.waypoints[0].lat]))
    m.fitBounds(b, { padding: { top: pad.current.top + 20, bottom: pad.current.bottom + 20, left: 50, right: 50 }, pitch: 35, bearing: 0, duration })
  }

  // open on the whole route, then swoop in to the first stop and start
  useEffect(() => {
    if (!ready) return
    const m = map.current
    if (!m) return
    const b = plan.waypoints.reduce((bb, w) => bb.extend([w.lon, w.lat]), new maplibregl.LngLatBounds([plan.waypoints[0].lon, plan.waypoints[0].lat], [plan.waypoints[0].lon, plan.waypoints[0].lat]))
    m.fitBounds(b, { padding: { top: pad.current.top + 20, bottom: pad.current.bottom + 20, left: 50, right: 50 }, pitch: 35, bearing: 0, duration: 1600 })
    const go = setTimeout(() => {
      setIntro(false)
      setPlaying(true)
    }, 2600)
    return () => clearTimeout(go)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  // the loop: advance time, move the runner, grow the trail, steer the camera
  useEffect(() => {
    const m = map.current
    if (!m || !ready || plan.beats.length === 0) return
    let raf = 0
    let last = performance.now()
    let lastUi = 0
    let cam: { lon: number; lat: number; zoom: number; bearing: number } | null = null
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const s = live.current
      if (s.playing) {
        s.t += dt * s.speed
        if (s.t >= plan.duration) {
          s.t = plan.duration - 1e-3
          s.playing = false
          setPlaying(false)
          setDone(true)
        }
      }
      const p = poseAt(plan, s.t)
      if (p) {
        // manual mode: ride to the next arrival, then wait for the next tap
        if (p.beat !== s.beat) {
          if (s.manual && s.playing && s.beat >= 0 && plan.beats[p.beat].kind !== 'move') {
            s.t = plan.beats[p.beat].t0 + 0.05
            s.playing = false
            setPlaying(false)
          }
          s.beat = p.beat
        }
        runner.current?.marker.setLngLat([p.lon, p.lat])
        if (runner.current) runner.current.icon.textContent = p.ticket?.icon ?? MODE_ICON[p.mode === 'day' ? 'stay' : p.mode]
        ;(m.getSource('fly-runner') as maplibregl.GeoJSONSource | undefined)?.setData(asPoints([{ lon: p.lon, lat: p.lat }]))
        const b = plan.beats[p.beat]
        const e = p.f < 0.5 ? 2 * p.f * p.f : 1 - Math.pow(-2 * p.f + 2, 2) / 2
        const upto = all.start[p.beat] + (b.kind === 'move' ? Math.round(e * (b.move.line.length - 1)) : 0)
        ;(m.getSource('fly-done') as maplibregl.GeoJSONSource | undefined)?.setData(asLine(all.pts.slice(0, Math.max(0, upto + 1))))
        if (p.wp !== s.passed) {
          s.passed = p.wp
          dots.current.forEach((d, i) => {
            d.style.background = i <= p.wp ? '#ff5a36' : 'rgba(19,21,26,.9)'
            d.style.scale = i === p.wp ? '1.25' : '1'
          })
          ;(m.getSource('fly-stops') as maplibregl.GeoJSONSource | undefined)?.setData(asPoints(plan.waypoints.map((w, i) => ({ lon: w.lon, lat: w.lat, on: i <= p.wp ? 1 : 0, hotel: w.hotel ? 1 : 0 }))))
        }
        if (s.follow && !s.intro) {
          // the first frame picks up from wherever the opening swoop left the camera
          if (!cam) cam = { lon: m.getCenter().lng, lat: m.getCenter().lat, zoom: m.getZoom(), bearing: m.getBearing() }
          const k = 1 - Math.exp(-dt * 3.2)
          cam.lon += (p.lon - cam.lon) * k
          cam.lat += (p.lat - cam.lat) * k
          cam.zoom += (p.zoom - cam.zoom) * k
          // long hops turn the view to face the direction of travel; short ones settle back to north up
          const aim = p.mode === 'long' || p.mode === 'transit' ? p.heading : 0
          cam.bearing += (turn(cam.bearing, aim) - cam.bearing) * k * 0.35
          m.jumpTo({ center: [cam.lon, cam.lat], zoom: cam.zoom, bearing: cam.bearing, padding: { top: pad.current.top, bottom: pad.current.bottom, left: 0, right: 0 }, pitch: p.mode === 'day' ? 30 : p.mode === 'long' ? 58 : 52 })
        } else if (!s.follow) {
          cam = null
        }
        if (now - lastUi > 110) {
          lastUi = now
          setPose(p)
          setT(s.t)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ready, plan, all])

  const toggle = () => {
    setIntro(false)
    if (done) {
      seek(0)
      setPlaying(true)
      return
    }
    setPlaying((v) => !v)
    setFollow(true)
  }

  const hop = (dir: 1 | -1) => {
    const times = plan.waypoints.map((_, i) => timeOfWaypoint(plan, i))
    const now = live.current.t
    const target = dir === 1 ? times.find((x) => x > now + 0.05) : [...times].reverse().find((x) => x < now - 0.6)
    setIntro(false)
    seek(target ?? (dir === 1 ? plan.duration - 1e-3 : 0))
  }

  // next stop: in manual mode it rides there and waits, in auto mode it jumps
  const next = () => {
    setIntro(false)
    if (auto) return hop(1)
    const b = plan.beats[live.current.beat] ?? plan.beats[0]
    if (b.kind !== 'move') live.current.t = Math.min(plan.duration - 1e-3, b.t1 + 0.001)
    setDone(false)
    setFollow(true)
    setPlaying(true)
  }

  // space plays and pauses, arrows skip a stop, Escape leaves
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
      if (e.key === ' ') {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') hop(-1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const dayMode = pose?.mode === 'day'
  const moving = Boolean(pose && pose.mode !== 'stay' && pose.mode !== 'day')
  // the stop the card is about: where the runner is, where it is heading, or the day's first stop
  const dayFirst = pose?.day ? plan.days.find((d) => d.day === pose.day) : undefined
  const showing = pose
    ? plan.waypoints[dayMode ? (dayFirst?.first ?? 0) : moving ? Math.min(plan.waypoints.length - 1, pose.wp + 1) : pose.wp]
    : plan.waypoints[0]
  const stopsSoFar = pose ? plan.waypoints.slice(0, dayMode ? pose.wp + 1 : pose.wp + 1).filter((w) => !w.hotel).length : 0
  const currentDay = showing?.day ?? planDays[0]
  const dayNo = currentDay ? diffDays(trip.startDate, currentDay) + 1 : 0
  const dayInfo = plan.days.find((d) => d.day === currentDay)
  const dayStops = plan.waypoints.map((w, i) => ({ w, i })).filter((x) => x.w.day === currentDay)
  const heading = moving && pose ? plan.waypoints[pose.wp] : null
  const hopKm = moving && heading && showing ? distanceKm(heading, showing) : 0

  // keep the current day's card in view as the run moves on
  useEffect(() => {
    const el = strip.current?.querySelector(`[data-day="${currentDay}"]`)
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [currentDay])

  // photos taken at the stop the runner is standing on
  const here = pose && pose.mode === 'stay' ? plan.waypoints[pose.wp] : null
  const nearPhotos = useMemo(
    () => (here ? photos.filter((p) => (here.idea && p.ideaId === here.idea.id) || (p.lat !== undefined && p.lon !== undefined && distanceKm({ lat: p.lat, lon: p.lon }, here) < 0.4)).slice(0, 3) : []),
    [here, photos],
  )

  const record = () => {
    const m = map.current
    if (!m || typeof MediaRecorder === 'undefined') return toast('Recording is not supported on this browser', 'error')
    const type = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)) ?? ''
    const chunks: Blob[] = []
    const r = new MediaRecorder(m.getCanvas().captureStream(30), { mimeType: type || undefined, videoBitsPerSecond: 6_000_000 })
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    r.onstop = () => {
      const blob = new Blob(chunks, { type: type || 'video/webm' })
      setVideo({ url: URL.createObjectURL(blob), type: blob.type })
      setRecording(false)
    }
    rec.current = r
    setVideo(null)
    setIntro(false)
    setSpeed(1)
    seek(0)
    setPlaying(true)
    setRecording(true)
    r.start(500)
  }
  useEffect(() => {
    if (done && recording) rec.current?.stop()
  }, [done, recording])
  useEffect(
    () => () => {
      if (rec.current?.state === 'recording') rec.current.stop()
    },
    [],
  )

  const shareVideo = async () => {
    if (!video) return
    const ext = video.type.includes('mp4') ? 'mp4' : 'webm'
    const file = new File([await (await fetch(video.url)).blob()], `${trip.name || 'trip'}-preview.${ext}`, { type: video.type })
    if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file], title: `${trip.name} trip preview` }).catch(() => {})
    else {
      const a = document.createElement('a')
      a.href = video.url
      a.download = file.name
      a.click()
    }
  }

  if (plan.waypoints.length < 2) {
    return (
      <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-bg p-8 text-center">
        <span className="text-5xl">🗺️</span>
        <h2 className="display text-2xl font-semibold">Plan a few places first</h2>
        <p className="max-w-sm text-muted">The trip preview follows the stops you have put on days, with pins. Add a few and come back to watch the trip run.</p>
        <button className="btn btn-primary" onClick={onClose}>
          Back to the map
        </button>
      </div>
    )
  }

  const idea = showing?.idea
  const w = currentDay ? weatherOn(currentDay) : undefined

  return (
    <div className="fixed inset-0 z-[60] bg-bg text-fg">
      <div className="absolute inset-0">
        <div ref={box} className="h-full w-full" />
      </div>

      {intro && (
        <button className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/45 text-center text-white backdrop-blur-[2px]" onClick={toggle}>
          <span className="text-xs font-bold tracking-[0.3em] text-white/70">TRIP PREVIEW</span>
          <span className="display px-6 text-4xl font-semibold lg:text-6xl">{trip.name}</span>
          <span className="text-white/80">
            {stops.length} stops · {fmtDistance(plan.km)} · {cities} {cities === 1 ? 'city' : 'cities'} · {planDays.length} days
          </span>
          <span className="mt-6 rounded-full bg-white/15 px-5 py-2 text-sm font-semibold">Tap to start</span>
        </button>
      )}

      {dayMode && currentDay && (
        <div key={currentDay} className="pointer-events-none absolute inset-x-0 top-[24%] z-10 flex animate-[pop_.45s_ease-out] flex-col items-center px-6 text-center text-white drop-shadow-[0_4px_18px_rgba(0,0,0,.85)]">
          <span className="text-xs font-bold tracking-[0.3em] text-white/80">
            DAY {dayNo} OF {days.length}
          </span>
          <span className="display text-4xl font-semibold lg:text-6xl">{fmtDay(currentDay)}</span>
          <span className="mt-1 text-lg text-white/90">
            {showing?.city}
            {w && ` · ${weatherIcon(w.code)} ${w.hi}° / ${w.lo}°${w.typical ? ' typical' : ''}`}
          </span>
          {dayInfo && (
            <span className="mt-1 text-sm text-white/80">
              {dayInfo.stops} {dayInfo.stops === 1 ? 'stop' : 'stops'}
              {dayInfo.km > 0.1 && ` · ${fmtDistance(dayInfo.km)} between them`}
            </span>
          )}
          <span className="mt-3 flex max-w-md flex-wrap justify-center gap-1.5">
            {dayStops
              .filter((x) => !x.w.hotel)
              .slice(0, 8)
              .map((x) => (
                <span key={x.i} className="rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold">
                  {x.w.n}. {x.w.title}
                </span>
              ))}
          </span>
        </div>
      )}

      <div ref={topBar} className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start gap-3 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <button className="btn btn-icon glass pointer-events-auto shrink-0 border border-line" onClick={onClose} aria-label="Close the preview">
          <Icon name="close" className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-2 lg:max-w-md">
          <div className="glass pointer-events-auto rounded-3xl border border-line p-3">
            <div className="flex items-center gap-3">
              {idea ? <IdeaThumb idea={idea} size={52} /> : <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-surface2 text-2xl">{showing?.hotel ? '🛏️' : '🗓️'}</span>}
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold tracking-[0.14em] text-accent">
                  DAY {dayNo} OF {days.length} · {currentDay ? fmtDay(currentDay).toUpperCase() : ''}
                </div>
                <div className="truncate font-semibold">
                  {moving ? 'Heading to ' : dayMode ? 'Starting at ' : ''}
                  {showing?.title}
                </div>
                <div className="truncate text-xs text-muted">
                  {showing?.city}
                  {idea && ` · ${category(idea.category).label} · ${priority(idea.priority).label}`}
                  {showing?.hotel && ' · where you are staying'}
                  {idea?.scheduledTime && ` · ${idea.scheduledTime}`}
                </div>
              </div>
            </div>
            {moving && heading && (
              <div className="mt-2 rounded-xl bg-surface2 px-3 py-2 text-xs text-muted">
                From <b className="text-fg">{heading.title}</b> · {fmtDistance(hopKm)} · {moveText(hopKm)}
              </div>
            )}
            {!moving && !dayMode && idea && (idea.placeName || idea.notes) && (
              <div className="mt-2 flex flex-col gap-1 text-xs text-muted">
                {idea.placeName && <span className="truncate">📍 {idea.placeName}</span>}
                {idea.notes && <span className="line-clamp-2">📝 {idea.notes}</span>}
              </div>
            )}
            <div className="mt-2 flex items-center gap-3 text-xs text-muted">
              <span>
                <b className="text-fg">{fmtDistance(pose?.km ?? 0)}</b> of {fmtDistance(plan.km)}
              </span>
              <span>
                Stop <b className="text-fg">{stopsSoFar}</b> of {stops.length}
              </span>
            </div>
          </div>
          {moving && pose?.ticket && (
            <div className="glass pointer-events-auto flex animate-[pop_.3s_ease-out] items-center gap-3 rounded-2xl border border-accent/50 px-3 py-2">
              <span className="text-2xl">{pose.ticket.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{pose.ticket.text}</span>
                {pose.ticket.sub && <span className="block truncate text-xs text-muted">{pose.ticket.sub}</span>}
              </span>
            </div>
          )}
        </div>
      </div>

      {nearPhotos.length > 0 && (
        <div key={here?.id} className="pointer-events-none absolute bottom-[13.5rem] left-4 flex animate-[pop_.4s_ease-out] lg:bottom-[17rem] lg:left-8">
          {nearPhotos.map((p, i) => (
            <img key={p.id} src={p.thumb} alt="" className="-ml-5 h-24 w-20 rounded-lg border-[3px] border-white object-cover shadow-2xl first:ml-0 lg:h-32 lg:w-28" style={{ transform: `rotate(${(i - 1) * 7}deg)` }} />
          ))}
        </div>
      )}

      <div ref={bottomBar} className="absolute inset-x-0 bottom-0 z-20 p-3 pb-[calc(2.4rem+env(safe-area-inset-bottom))]">
        {video && (
          <div className="glass mx-auto mb-3 flex max-w-md items-center gap-3 rounded-3xl border border-line p-4">
            <span className="text-3xl">🎬</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Your video is ready</span>
              <span className="block text-xs text-muted">The map run, without the buttons.</span>
            </span>
            <button className="btn btn-primary btn-sm" onClick={shareVideo}>
              Save or share
            </button>
          </div>
        )}
        {done && !recording && (
          <div className="glass mx-auto mb-3 max-w-md rounded-3xl border border-line p-5 text-center">
            <div className="text-3xl">🏁</div>
            <h3 className="display mt-1 text-2xl font-semibold">That is the trip</h3>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              {[
                [fmtDistance(plan.km), 'between stops'],
                [String(stops.length), 'stops'],
                [String(cities), cities === 1 ? 'city' : 'cities'],
                [String(planDays.length), 'planned days'],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl bg-surface2 px-1 py-2">
                  <div className="display text-lg font-semibold">{v}</div>
                  <div className="text-[10px] text-muted">{l}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn btn-primary flex-1" onClick={toggle}>
                Watch again
              </button>
              <button className="btn" onClick={() => overview()}>
                Overview
              </button>
            </div>
          </div>
        )}

        {drawer && (
          <div className="glass mx-auto mb-2 max-h-48 max-w-3xl overflow-y-auto rounded-3xl border border-line p-2">
            <div className="px-2 pt-1 pb-1 text-[10px] font-bold tracking-[0.14em] text-muted">
              DAY {dayNo} · {currentDay ? fmtDay(currentDay).toUpperCase() : ''}
            </div>
            {dayStops.map(({ w: stop, i }) => {
              const here = pose ? (pose.mode === 'stay' ? pose.wp === i : moving ? pose.wp + 1 === i : false) : false
              return (
                <button
                  key={i}
                  className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left ${here ? 'bg-accent/15' : 'active:bg-surface2'}`}
                  onClick={() => {
                    setIntro(false)
                    seek(timeOfWaypoint(plan, i))
                  }}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${here ? 'bg-accent text-accent-fg' : 'bg-surface3'}`}>{stop.hotel ? '🛏️' : stop.n}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{stop.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {stop.hotel ? 'Where you are staying' : `${category(stop.idea!.category).label}${stop.idea!.scheduledTime ? ` · ${stop.idea!.scheduledTime}` : ''}`}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}

        <div className="glass mx-auto max-w-3xl rounded-3xl border border-line p-2.5">
          <div className="scroll-x mb-2" ref={strip}>
            {plan.days.map((d) => {
              const on = currentDay === d.day
              const city = plan.waypoints[d.first]?.city
              return (
                <button
                  key={d.day}
                  data-day={d.day}
                  className={`flex min-w-[4.6rem] shrink-0 flex-col rounded-xl border px-2.5 py-1.5 text-left transition ${on ? 'border-accent bg-accent/15' : 'border-line bg-surface2'}`}
                  onClick={() => {
                    setIntro(false)
                    seek(timeOfDay(plan, d.day))
                  }}
                >
                  <span className={`text-[10px] font-bold tracking-wider ${on ? 'text-accent' : 'text-muted'}`}>DAY {diffDays(trip.startDate, d.day) + 1}</span>
                  <span className="text-[13px] leading-tight font-semibold">{fmtDay(d.day).replace(/^[A-Za-z]+, /, '')}</span>
                  <span className="truncate text-[10px] text-muted">
                    {city} · {d.stops}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn btn-primary btn-icon h-11 w-11 shrink-0 text-base" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
              {done ? '↺' : playing ? '❚❚' : '▶'}
            </button>
            <div className="relative min-w-0 flex-1">
              <input
                type="range"
                className="relative z-10 h-2 w-full accent-[var(--accent)]"
                min={0}
                max={1000}
                value={Math.round((t / plan.duration) * 1000)}
                aria-label="Trip progress"
                onChange={(e) => {
                  setIntro(false)
                  setPlaying(false)
                  seek((Number(e.target.value) / 1000) * plan.duration)
                }}
              />
              {plan.days.map((d) => (
                <span key={d.day} className="pointer-events-none absolute top-5 h-1.5 w-px bg-white/40" style={{ left: `${(d.t0 / plan.duration) * 100}%` }} />
              ))}
            </div>
            <button className="min-h-9 shrink-0 rounded-xl bg-surface2 px-2.5 text-xs font-bold" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label="Change speed">
              {speed}x
            </button>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <div className="flex shrink-0 rounded-xl bg-surface2 p-0.5" role="group" aria-label="Playback mode">
              <button className={`min-h-8 rounded-lg px-2.5 text-xs font-bold ${auto ? 'bg-accent text-accent-fg' : 'text-muted'}`} onClick={() => setAuto(true)}>
                Auto
              </button>
              <button className={`min-h-8 rounded-lg px-2.5 text-xs font-bold ${!auto ? 'bg-accent text-accent-fg' : 'text-muted'}`} onClick={() => setAuto(false)}>
                Manual
              </button>
            </div>
            <button className="btn btn-sm px-2.5" onClick={() => hop(-1)} aria-label="Previous stop">
              ⏮
            </button>
            <button className={`btn btn-sm flex-1 whitespace-nowrap ${!auto ? 'btn-primary' : ''}`} onClick={next} aria-label="Next stop">
              Next ⏭
            </button>
            <button className={`btn btn-sm px-2.5 ${drawer ? 'btn-primary' : ''}`} onClick={() => setDrawer(!drawer)} aria-label="Stops on this day">
              📋
            </button>
            <button className={`btn btn-sm px-2.5 ${more ? 'btn-primary' : ''}`} onClick={() => setMore(!more)} aria-label="More options">
              ⋯
            </button>
          </div>
          {more && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button className="btn btn-sm" onClick={() => overview()}>
                🗺️ Overview
              </button>
              <button className={`btn btn-sm ${follow ? 'btn-primary' : ''}`} onClick={() => setFollow(!follow)}>
                🎥 {follow ? 'Following' : 'Follow'}
              </button>
              <button className="btn btn-sm" disabled={!online} onClick={() => setKind(kind === 'satellite' ? 'map' : 'satellite')}>
                {kind === 'satellite' ? '🗺️ Map' : '🛰️ Satellite'}
              </button>
              <button className={`btn btn-sm ${recording ? 'btn-primary' : ''}`} onClick={() => (recording ? rec.current?.stop() : record())}>
                {recording ? '⏺ Recording… stop' : '🎬 Record'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export type { Hotel }
