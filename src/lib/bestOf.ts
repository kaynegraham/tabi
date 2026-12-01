import type { Photo } from '../types'
import { lookDistance } from './photoSort'

const DULL = new Set(['Signs & menus', 'Other', 'Photos', 'RAW'])

// a steady number between 0 and 1 for a photo and a shuffle, so the same shuffle gives the same picks
const jitter = (id: string, seed: number) => {
  let h = 2166136261 ^ seed
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

// How good the photo looks counts most once it has been rated on the device; a shuffle only nudges close calls.
const score = (p: Photo, seed: number) =>
  (p.fav ? 100 : 0) + (p.quality ?? 0.4) * 40 + (p.caption ? 6 : 0) + (p.place ? 4 : 0) + (p.lat !== undefined ? 2 : 0) + (DULL.has(p.category) ? 0 : 4) + jitter(p.id, seed) * 6

// What the picks can be narrowed to, for a post about one thing
export const PICK_FILTERS: { id: string; label: string; categories: string[] }[] = [
  { id: 'people', label: '🙂 People', categories: ['People'] },
  { id: 'cars', label: '🏎️ Cars', categories: ['Cars'] },
  { id: 'places', label: '⛩️ Places', categories: ['Sights', 'Nature'] },
  { id: 'food', label: '🍜 Food', categories: ['Food'] },
  { id: 'stays', label: '🛏️ Stays and travel', categories: ['Hotel', 'Transport'] },
]

// The best few, spread across the days instead of all from one afternoon: hearted photos first, then the best of each day in turn.
// Photos taken within a minute of one already chosen are skipped, so a burst of the same shot counts once.
export function topPicks(photos: Photo[], n: number, seed = 0, skip: Set<string> = new Set()): Photo[] {
  const pool = photos.filter((p) => !p.video && !p.undated && !skip.has(p.id) && (p.thumb || p.src || p.previewKey || p.key))
  const picked: Photo[] = []
  // a burst, or the same view shot twice, counts once
  const near = (p: Photo) => picked.some((q) => Math.abs(q.takenAt - p.takenAt) < 60_000 || lookDistance(q.look, p.look) <= 6)

  for (const p of pool.filter((x) => x.fav).sort((a, b) => a.takenAt - b.takenAt)) {
    if (picked.length >= n) break
    if (!near(p)) picked.push(p)
  }

  const days = new Map<string, Photo[]>()
  for (const p of pool) if (!p.fav) days.set(p.day, [...(days.get(p.day) ?? []), p])
  const queues = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, list]) => list.sort((a, b) => score(b, seed) - score(a, seed)))
  while (picked.length < n && queues.some((q) => q.length)) {
    for (const q of queues) {
      while (q.length && near(q[0])) q.shift()
      const next = q.shift()
      if (next && picked.length < n) picked.push(next)
    }
  }
  return picked.sort((a, b) => a.takenAt - b.takenAt)
}

export interface Stats {
  photos: number
  videos: number
  days: number
  places: number
  busiest?: { day: string; count: number }
  device?: string
}

export function statsOf(photos: Photo[]): Stats {
  const dated = photos.filter((p) => !p.undated)
  const perDay = new Map<string, number>()
  dated.forEach((p) => perDay.set(p.day, (perDay.get(p.day) ?? 0) + 1))
  const busiest = [...perDay].sort((a, b) => b[1] - a[1])[0]
  const devices = new Map<string, number>()
  photos.forEach((p) => p.camera && devices.set(p.camera, (devices.get(p.camera) ?? 0) + 1))
  return {
    photos: photos.filter((p) => !p.video).length,
    videos: photos.filter((p) => p.video).length,
    days: perDay.size,
    places: new Set(photos.map((p) => p.city).filter(Boolean)).size,
    busiest: busiest ? { day: busiest[0], count: busiest[1] } : undefined,
    device: [...devices].sort((a, b) => b[1] - a[1])[0]?.[0],
  }
}
