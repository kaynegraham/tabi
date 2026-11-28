import type { Flight } from '../types'
import { apiFetch } from './api'

export type Lookup = Omit<Flight, 'id' | 'bookingRef' | 'notes' | 'checkedAt'>
export type LookupResult = { flight: Lookup } | { error: 'not-configured' | 'not-found' | 'quota' | 'failed' }

export const normalizeNumber = (s: string) => s.replace(/\s+/g, '').toUpperCase()
export const validNumber = (s: string) => /^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(normalizeNumber(s))

export async function lookupFlight(number: string, date: string, signal?: AbortSignal): Promise<LookupResult> {
  try {
    const res = await apiFetch(`/api/flight?number=${encodeURIComponent(normalizeNumber(number))}&date=${date}`, { signal })
    // no function deployed (the site answers with a web page instead of JSON) or no API key set
    if (res.status === 501 || res.status === 403 || !(res.headers.get('content-type') ?? '').includes('json')) return { error: 'not-configured' }
    if (res.status === 404) return { error: 'not-found' }
    if (res.status === 429) return { error: 'quota' }
    if (!res.ok) return { error: 'failed' }
    return { flight: ((await res.json()) as { flight: Lookup }).flight }
  } catch {
    return { error: 'failed' }
  }
}

// ---- time

// 'YYYY-MM-DDTHH:MM' read as wall-clock time in the given zone, as a UTC timestamp.
export function zonedToUtc(local: string, tz: string) {
  const [d, t = '00:00'] = local.split('T')
  const [y, m, day] = d.split('-').map(Number)
  const [h, min] = t.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, day, h, min)
  const offset = (at: number) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(at))
    const g = (k: string) => +parts.find((p) => p.type === k)!.value
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - at
  }
  let utc = guess - offset(guess)
  utc = guess - offset(utc)
  return utc
}

export const depAt = (f: Flight) => f.depRevised || f.depLocal
export const arrAt = (f: Flight) => f.arrRevised || f.arrLocal

export const depInstant = (f: Flight) => (f.depLocal ? zonedToUtc(depAt(f)!, f.fromTz ?? 'UTC') : zonedToUtc(`${f.date}T12:00`, 'UTC'))
const arrInstant = (f: Flight) => (f.arrLocal && f.toTz ? zonedToUtc(arrAt(f)!, f.toTz) : depInstant(f) + 18 * 36e5)

export function durationMinutes(f: Flight) {
  if (!f.depLocal || !f.arrLocal || !f.fromTz || !f.toTz) return null
  const m = Math.round((zonedToUtc(f.arrLocal, f.toTz) - zonedToUtc(f.depLocal, f.fromTz)) / 6e4)
  return m > 0 ? m : null
}

export const fmtDuration = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
export const clock = (local?: string) => local?.slice(11, 16) ?? ''

export function delayMinutes(f: Flight) {
  if (!f.depLocal || !f.depRevised || !f.fromTz) return 0
  return Math.round((zonedToUtc(f.depRevised, f.fromTz) - zonedToUtc(f.depLocal, f.fromTz)) / 6e4)
}

// ---- status

type Tone = 'ok' | 'warn' | 'bad' | 'muted'
const STATUS: Record<string, { label: string; tone: Tone }> = {
  Expected: { label: 'On schedule', tone: 'muted' },
  CheckIn: { label: 'Check-in open', tone: 'ok' },
  Boarding: { label: 'Boarding', tone: 'ok' },
  GateClosed: { label: 'Gate closed', tone: 'warn' },
  Departed: { label: 'Departed', tone: 'ok' },
  EnRoute: { label: 'In the air', tone: 'ok' },
  Approaching: { label: 'Approaching', tone: 'ok' },
  Arrived: { label: 'Landed', tone: 'ok' },
  Delayed: { label: 'Delayed', tone: 'warn' },
  Canceled: { label: 'Cancelled', tone: 'bad' },
  CanceledUncertain: { label: 'May be cancelled', tone: 'bad' },
  Diverted: { label: 'Diverted', tone: 'bad' },
}
export const statusInfo = (f: Flight) => {
  const late = delayMinutes(f)
  const base = f.status ? STATUS[f.status] : undefined
  if (base && late >= 15 && base.tone !== 'bad') return { label: `${base.label}, ${late} min late`, tone: 'warn' as Tone }
  return base
}

// ---- when to ask the server again (each lookup costs quota on the free plan)

const final = new Set(['Arrived', 'Canceled'])
export function refreshDue(f: Flight, now = Date.now()) {
  if (!f.number || !f.date) return false
  if (f.checkedAt === undefined) return true
  if (final.has(f.status ?? '') || now > arrInstant(f) + 6 * 36e5) return false
  const hours = (depInstant(f) - now) / 36e5
  const ageHours = (now - f.checkedAt) / 36e5
  if (hours > 72) return ageHours > 24
  if (hours > 24) return ageHours > 6
  return ageHours > 1
}

