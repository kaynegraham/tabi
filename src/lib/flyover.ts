import { distanceKm } from './geo'
import { itemsOn } from './schedule'
import type { Idea } from '../types'

export interface Waypoint {
  id: string
  lat: number
  lon: number
  title: string
  city: string
  day: string
  hotel: boolean
  idea?: Idea
  // 1-based number among the stops, hotels not counted
  n: number
}

export interface Ticket {
  icon: string
  text: string
  sub: string
}

export interface Leg extends Ticket {
  date: string
  from: string
  to: string
}

export interface Move {
  ticket?: Ticket
  from: number
  to: number
  km: number
  // the drawn path, curved a little when the trip jumps between cities
  line: [number, number][]
  mode: 'walk' | 'transit' | 'long'
}

export interface DayInfo {
  day: string
  // index of the day's first waypoint
  first: number
  stops: number
  km: number
  // when the day's overview starts on the timeline
  t0: number
}

export type Beat =
  | { kind: 'dwell'; wp: number; t0: number; t1: number }
  | { kind: 'move'; move: Move; t0: number; t1: number }
  // a pause on the whole day before it starts: the camera pulls out to show where the day goes
  | { kind: 'day'; day: string; wp: number; centre: { lat: number; lon: number }; zoom: number; t0: number; t1: number }

export interface Plan {
  waypoints: Waypoint[]
  beats: Beat[]
  duration: number
  km: number
  // cumulative km at the start of each beat
  kmAt: number[]
  days: DayInfo[]
}

export interface Hotel {
  name: string
  at: { lat: number; lon: number }
  city: string
  from: string
  to: string
}

// seconds at normal speed: long enough to read a stop, not rush past it
const DWELL = 3.6
const DAY_BEAT = 3.4

function curve(a: [number, number], b: [number, number], km: number): [number, number][] {
  const steps = Math.max(8, Math.min(60, Math.round(km / 2)))
  // bend long hops sideways so a Tokyo to Kyoto leg reads as an arc, not a ruler line
  const bend = km > 25 ? Math.min(0.18, km / 2500) : 0
  const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * bend
  const my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend
  const out: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    out.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * mx + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * my + t * t * b[1]])
  }
  return out
}

// Turns the plan into an ordered run of stops with a timeline: a pause at each, and a move between them sized so long hops take longer.
const loose = (a: string, b: string) => Boolean(a && b && (a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase())))

export function buildPlan(days: string[], ideas: Idea[], hotels: Hotel[], legs: Leg[] = []): Plan {
  const waypoints: Waypoint[] = []
  let lastHotel = ''
  let n = 0
  for (const d of days) {
    const stay = hotels.find((h) => h.from <= d && d <= h.to)
    const items = itemsOn(ideas, d).filter((i) => i.lat !== undefined && i.lon !== undefined)
    if (items.length === 0) continue
    if (stay && stay.name !== lastHotel) {
      waypoints.push({ id: `h:${stay.name}:${d}`, lat: stay.at.lat, lon: stay.at.lon, title: stay.name, city: stay.city, day: d, hotel: true, n: 0 })
      lastHotel = stay.name
    }
    for (const i of items) {
      const prev = waypoints[waypoints.length - 1]
      if (prev && !prev.hotel && prev.title === i.title && prev.day === d) continue
      waypoints.push({ id: `i:${i.id}`, lat: i.lat!, lon: i.lon!, title: i.title, city: i.city, day: d, hotel: false, idea: i, n: ++n })
    }
  }

  const beats: Beat[] = []
  const kmAt: number[] = []
  const dayInfo: DayInfo[] = []
  let t = 0
  let km = 0
  const overview = (day: string) => {
    const pts = waypoints.filter((w) => w.day === day)
    const lats = pts.map((w) => w.lat)
    const lons = pts.map((w) => w.lon)
    const centre = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lon: (Math.min(...lons) + Math.max(...lons)) / 2 }
    const span = Math.max(Math.max(...lons) - Math.min(...lons), (Math.max(...lats) - Math.min(...lats)) * 1.5, 0.004)
    // a degree of longitude across roughly the width of a phone map at zoom z is 360 / 2^z / 1.4
    const zoom = Math.max(6, Math.min(15, Math.log2(360 / (span * 2.2))))
    return { centre, zoom }
  }
  waypoints.forEach((w, idx) => {
    const prev = waypoints[idx - 1]
    if (!prev || prev.day !== w.day) {
      const o = overview(w.day)
      const same = waypoints.filter((x) => x.day === w.day)
      let dayKm = 0
      for (let k = 1; k < same.length; k++) dayKm += distanceKm(same[k - 1], same[k])
      dayInfo.push({ day: w.day, first: idx, stops: same.filter((x) => !x.hotel).length, km: dayKm, t0: t })
      kmAt.push(km)
      beats.push({ kind: 'day', day: w.day, wp: Math.max(0, idx - 1), centre: o.centre, zoom: o.zoom, t0: t, t1: t + DAY_BEAT })
      t += DAY_BEAT
      // the move into the day's first stop comes after its overview
      if (prev) {
        const dist = distanceKm(prev, w)
        const move: Move = { from: idx - 1, to: idx, km: dist, line: curve([prev.lon, prev.lat], [w.lon, w.lat], dist), mode: dist < 1.8 ? 'walk' : dist < 40 ? 'transit' : 'long' }
        const ticket = dist >= 3 ? (legs.find((l) => l.date >= prev.day && l.date <= w.day && loose(prev.city, l.from) && loose(w.city, l.to)) ?? (dist >= 40 ? legs.find((l) => l.date >= prev.day && l.date <= w.day) : undefined)) : undefined
        if (ticket) move.ticket = ticket
        const dur = moveTime(dist) + (ticket ? 0.8 : 0)
        kmAt.push(km)
        beats.push({ kind: 'move', move, t0: t, t1: t + dur })
        t += dur
        km += dist
      }
    }
    kmAt.push(km)
    beats.push({ kind: 'dwell', wp: idx, t0: t, t1: t + DWELL })
    t += DWELL
    const next = waypoints[idx + 1]
    // within a day the move follows directly; between days it was placed after the next day's overview
    if (!next || next.day !== w.day) return
    const dist = distanceKm(w, next)
    const move: Move = { from: idx, to: idx + 1, km: dist, line: curve([w.lon, w.lat], [next.lon, next.lat], dist), mode: dist < 1.8 ? 'walk' : dist < 40 ? 'transit' : 'long' }
    // a booked train, bus or flight that covers this hop gets shown while the runner rides it
    const ticket = dist >= 3 ? (legs.find((l) => l.date >= w.day && l.date <= next.day && loose(w.city, l.from) && loose(next.city, l.to)) ?? (dist >= 40 ? legs.find((l) => l.date >= w.day && l.date <= next.day) : undefined)) : undefined
    if (ticket) move.ticket = ticket
    const dur = moveTime(dist) + (ticket ? 0.8 : 0)
    kmAt.push(km)
    beats.push({ kind: 'move', move, t0: t, t1: t + dur })
    t += dur
    km += dist
  })
  return { waypoints, beats, duration: t, km, kmAt, days: dayInfo }
}

// Seconds a hop takes at normal speed: a block or two is quick, a city to city jump gets room to be seen.
const moveTime = (km: number) => 1.8 + Math.min(6, Math.sqrt(km) * 0.65)

// "about 14 min walk", for the card shown while heading to the next stop.
export function moveText(km: number) {
  if (km < 0.15) return 'next door'
  const road = km * 1.25
  if (road < 1.8) return `about ${Math.max(1, Math.round((road / 4.8) * 60))} min walk`
  if (km < 40) return `about ${Math.max(5, Math.round((road / 22) * 60) + 8)} min by train or taxi`
  return `about ${Math.round(km)} km, a train or flight away`
}

export interface Pose {
  lat: number
  lon: number
  heading: number
  beat: number
  // 0 to 1 through the current beat
  f: number
  km: number
  wp: number
  mode: Move['mode'] | 'stay' | 'day'
  // zoom this moment calls for
  zoom: number
  ticket?: Ticket
  // for a day overview
  day?: string
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2)

const bearing = (a: [number, number], b: [number, number]) => {
  const k = Math.PI / 180
  const y = Math.sin((b[0] - a[0]) * k) * Math.cos(b[1] * k)
  const x = Math.cos(a[1] * k) * Math.sin(b[1] * k) - Math.sin(a[1] * k) * Math.cos(b[1] * k) * Math.cos((b[0] - a[0]) * k)
  return ((Math.atan2(y, x) / k) + 360) % 360
}

// Where the runner is at time t.
export function poseAt(plan: Plan, t: number): Pose | null {
  if (plan.beats.length === 0) return null
  const tt = Math.max(0, Math.min(plan.duration - 1e-6, t))
  let bi = plan.beats.findIndex((b) => tt >= b.t0 && tt < b.t1)
  if (bi < 0) bi = plan.beats.length - 1
  const b = plan.beats[bi]
  const f = (tt - b.t0) / (b.t1 - b.t0)
  if (b.kind === 'day') {
    return { lat: b.centre.lat, lon: b.centre.lon, heading: 0, beat: bi, f, km: plan.kmAt[bi] ?? 0, wp: b.wp, mode: 'day', zoom: b.zoom, day: b.day }
  }
  if (b.kind === 'dwell') {
    const w = plan.waypoints[b.wp]
    const nextMove = plan.beats[bi + 1]
    const prevMove = plan.beats[bi - 1]
    const m = nextMove?.kind === 'move' ? nextMove.move : prevMove?.kind === 'move' ? prevMove.move : null
    const heading = m ? bearing(m.line[0], m.line[m.line.length - 1]) : 0
    return { lat: w.lat, lon: w.lon, heading, beat: bi, f, km: plan.kmAt[bi] ?? 0, wp: b.wp, mode: 'stay', zoom: 14.8 }
  }
  const e = ease(f)
  const pts = b.move.line
  const pos = e * (pts.length - 1)
  const i = Math.min(pts.length - 2, Math.floor(pos))
  const r = pos - i
  const lon = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * r
  const lat = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * r
  const mid = Math.max(5.4, Math.min(14, 14.6 - Math.log2(Math.max(b.move.km, 0.4) / 0.7) * 1.05))
  const zoom = 14.8 + (mid - 14.8) * Math.sin(Math.PI * f)
  return { lat, lon, heading: bearing(pts[i], pts[i + 1]), beat: bi, f, km: (plan.kmAt[bi] ?? 0) + b.move.km * e, wp: b.move.from, mode: b.move.mode, zoom, ticket: b.move.ticket }
}

// The time at which the runner arrives at waypoint i.
export const timeOfWaypoint = (plan: Plan, i: number) => plan.beats.find((b) => b.kind === 'dwell' && b.wp === i)?.t0 ?? 0

export const timeOfDay = (plan: Plan, day: string) => plan.days.find((d) => d.day === day)?.t0 ?? 0
