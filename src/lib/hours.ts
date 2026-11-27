import { cached, remember } from './geo'

// OpenStreetMap opening_hours, for the common patterns only: "Mo-Fr 09:00-17:00; Sa,Su 10:00-18:00; Mo off", "24/7".
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export interface Hours {
  raw: string
  // per weekday (0 = Sunday), the open ranges as minutes since midnight; empty means closed all day
  week: [number, number][][]
}

const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function daysOf(spec: string): number[] | null {
  const out = new Set<number>()
  for (const part of spec.split(',')) {
    const r = /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/.exec(part.trim())
    if (!r) return null
    const a = DAYS.indexOf(r[1])
    const b = r[2] ? DAYS.indexOf(r[2]) : a
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d)
      if (d === b) break
    }
  }
  return [...out]
}

export function parseHours(raw: string): Hours | null {
  const text = raw.trim()
  if (!text) return null
  if (text === '24/7') return { raw: text, week: Array.from({ length: 7 }, () => [[0, 1440]] as [number, number][]) }
  const week: [number, number][][] = Array.from({ length: 7 }, () => [])
  let touched = false
  for (const rule of text.split(';')) {
    const r = rule.trim()
    if (!r || /^PH\b/.test(r)) continue
    const m = /^(?:([A-Za-z,\- ]+?)\s+)?((?:\d{1,2}:\d{2}-\d{1,2}:\d{2}(?:\s*,\s*)?)+|off|closed)$/.exec(r)
    if (!m) return null
    const days = m[1] ? daysOf(m[1].replace(/\s+/g, '')) : [0, 1, 2, 3, 4, 5, 6]
    if (!days) return null
    const ranges: [number, number][] = /off|closed/.test(m[2])
      ? []
      : m[2].split(',').map((x) => {
          const [a, b] = x.trim().split('-')
          const end = mins(b)
          return [mins(a), end <= mins(a) ? end + 1440 : end]
        })
    for (const d of days) week[d] = ranges
    touched = true
  }
  return touched ? { raw: text, week } : null
}

const hm = (n: number) => `${String(Math.floor((n % 1440) / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

export const dayHours = (h: Hours, weekday: number) => (h.week[weekday].length ? h.week[weekday].map(([a, b]) => (a === 0 && b >= 1440 ? 'open 24 hours' : `${hm(a)}–${hm(b)}`)).join(', ') : 'closed')

// Whether the place is open on a date (YYYY-MM-DD) and, when a time is given, at that time.
export function openAt(h: Hours, date: string, time?: string): { open: boolean; hours: string } {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay()
  const ranges = h.week[weekday]
  const hours = dayHours(h, weekday)
  if (ranges.length === 0) return { open: false, hours }
  if (!time) return { open: true, hours }
  const t = mins(time)
  return { open: ranges.some(([a, b]) => t >= a && t < b), hours }
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')

interface Element {
  tags?: Record<string, string>
}

// Looks up a place's opening hours near its pin. Remembered for a month, including "none found".
export async function hoursFor(id: string, name: string, lat: number, lon: number, signal?: AbortSignal): Promise<Hours | null> {
  const key = `tabi:hours:${id}:${lat.toFixed(4)},${lon.toFixed(4)}`
  const hit = cached<{ t: number; raw: string }>(key)
  if (hit && Date.now() - hit.t < 30 * 864e5) return hit.raw ? parseHours(hit.raw) : null
  const query = `[out:json][timeout:10];nwr(around:70,${lat},${lon})["opening_hours"];out tags 10;`
  const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`, { signal })
  if (!res.ok) return null
  const els = ((await res.json()) as { elements?: Element[] }).elements ?? []
  const n = norm(name)
  const pick = els.find((e) => e.tags?.name && (norm(e.tags.name).includes(n) || n.includes(norm(e.tags.name)) || (e.tags['name:en'] && norm(e.tags['name:en']).includes(n)))) ?? (els.length === 1 ? els[0] : undefined)
  const raw = pick?.tags?.opening_hours ?? ''
  remember(key, { t: Date.now(), raw })
  return raw ? parseHours(raw) : null
}
