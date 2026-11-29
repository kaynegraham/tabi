import { useSyncExternalStore } from 'react'
import { dayOf } from './dates'
import { savePhoto } from './db'
import { prepareForBucket } from './photo'
import { ApiError, call } from './photoStore'
import { HttpError, limiter, sleep, uploadFile, type Api, type Deps, type Transport } from './uploadEngine'
import { contentTypeFor } from '../../api/_lib/formats'
import { toast } from './toast'
import type { Photo } from '../types'

// The upload queue for the whole app. It lives outside React, so uploads carry on while the person moves between pages,
// and the Photos page just shows what it is doing.

export interface Source {
  name: string
  size: number
  type: string
  // changes if the file is edited; part of what makes the same file recognisable the second time
  identity: string
  modified?: number
  read: (start: number, end: number, signal: AbortSignal) => Promise<Blob>
  // The whole file as one Blob, for sources where that is cheap enough to make a viewing copy from. Others return null.
  whole?: (signal: AbortSignal) => Promise<Blob | null>
}

export const fromFile = (f: File): Source => ({
  name: f.name,
  size: f.size,
  type: f.type,
  identity: `${f.name}|${f.size}|${f.lastModified}`,
  modified: f.lastModified,
  read: async (a, b) => f.slice(a, b),
  whole: async () => f,
})

export interface Batch {
  tripId: string
  timezone: string
  uid: string
  uploaderName: string
  category: string
  caption: string
  idea?: { id: string; title: string; placeName?: string; city: string; lat?: number; lon?: number }
  cityOn: (day: string) => string
  // true for photos this person already uploaded, so picking the same folder twice does not duplicate anything
  has: (photoId: string) => boolean
  locate: () => Promise<{ lat: number; lon: number } | null>
}

export type Status = 'queued' | 'preparing' | 'uploading' | 'saving' | 'done' | 'skipped' | 'failed' | 'paused'

export interface Item {
  n: number
  name: string
  size: number
  sent: number
  status: Status
  note?: string
  error?: string
}

interface Entry extends Item {
  batch: Batch
  source: Source
  id?: string
  ctl?: AbortController
  tries?: number
}

export interface Snapshot {
  total: number
  done: number
  skipped: number
  failed: number
  active: number
  bytesTotal: number
  bytesSent: number
  speed: number // bytes per second, smoothed over the last ten seconds
  paused: boolean
  offline: boolean
  // the ones worth showing: working, waiting at the front, and failed. Finished ones are only counted.
  shown: Item[]
}

const FILES_AT_ONCE = 3
const PUTS_AT_ONCE = 6

const entries = new Map<number, Entry>()
let counter = 0
let doneBytes = 0 // bytes of finished items already dropped from the map
let tallies = { total: 0, done: 0, skipped: 0 }
let paused = false
let snapshot: Snapshot = empty()
const listeners = new Set<() => void>()
const samples: { t: number; sent: number }[] = []
let lastEmit = 0
let timer: ReturnType<typeof setTimeout> | undefined
let finishedBatch = { count: 0, bytes: 0, tripId: '', name: '' }

function empty(): Snapshot {
  return { total: 0, done: 0, skipped: 0, failed: 0, active: 0, bytesTotal: 0, bytesSent: 0, speed: 0, paused: false, offline: false, shown: [] }
}

function build(): Snapshot {
  let failed = 0
  let active = 0
  let bytesTotal = doneBytes
  let bytesSent = doneBytes
  const shown: Item[] = []
  const working: Item[] = []
  const rest: Item[] = []
  for (const e of entries.values()) {
    bytesTotal += e.size
    bytesSent += e.status === 'done' || e.status === 'skipped' ? e.size : e.sent
    if (e.status === 'failed') failed++
    const item: Item = { n: e.n, name: e.name, size: e.size, sent: e.sent, status: e.status, note: e.note, error: e.error }
    if (e.status === 'preparing' || e.status === 'uploading' || e.status === 'saving') {
      active++
      working.push(item)
    } else if (e.status === 'failed') shown.push(item)
    else if (rest.length < 6 && (e.status === 'queued' || e.status === 'paused')) rest.push(item)
  }
  const now = Date.now()
  samples.push({ t: now, sent: bytesSent })
  while (samples.length > 2 && now - samples[0].t > 10_000) samples.shift()
  const span = (now - samples[0].t) / 1000
  const speed = span >= 1 && active > 0 ? Math.max(0, (bytesSent - samples[0].sent) / span) : 0
  return { ...tallies, failed, active, bytesTotal, bytesSent, speed, paused, offline: typeof navigator !== 'undefined' && !navigator.onLine, shown: [...working, ...shown, ...rest] }
}

function emit(force = false) {
  const now = Date.now()
  if (!force && now - lastEmit < 250) {
    timer ??= setTimeout(() => ((timer = undefined), emit(true)), 250)
    return
  }
  if (timer) clearTimeout(timer)
  timer = undefined
  lastEmit = now
  snapshot = build()
  listeners.forEach((l) => l())
}

export const useUploads = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => snapshot,
  )

// ---- the real network pieces ----

const apiFor = (tripId: string): Api => ({
  start: (a) => call({ action: 'start', tripId, ...a }),
  sign: async (a) => (await call<{ urls: Record<number, string> }>({ action: 'sign', tripId, ...a })).urls,
  complete: async (a) => void (await call({ action: 'complete', tripId, ...a })),
  abort: async (a) => void (await call({ action: 'abort', tripId, ...a })),
})

// XMLHttpRequest rather than fetch, because only it reports how much of an upload has been sent.
const STALL_MS = 45_000
const transport: Transport = {
  put: (url, body, { headers, onProgress, signal }) =>
    new Promise((resolve, reject) => {
      const x = new XMLHttpRequest()
      let stall: ReturnType<typeof setTimeout>
      const kick = () => {
        clearTimeout(stall)
        stall = setTimeout(() => (x.abort(), reject(new TypeError('The connection stalled'))), STALL_MS)
      }
      const stop = () => (clearTimeout(stall), x.abort(), reject(new DOMException('Cancelled', 'AbortError')))
      if (signal.aborted) return stop()
      signal.addEventListener('abort', stop, { once: true })
      const end = () => (clearTimeout(stall), signal.removeEventListener('abort', stop))
      x.open('PUT', url)
      for (const [k, v] of Object.entries(headers ?? {})) x.setRequestHeader(k, v)
      x.upload.onprogress = (e) => (kick(), onProgress(e.loaded))
      x.onload = () => {
        end()
        if (x.status >= 200 && x.status < 300) resolve({ etag: x.getResponseHeader('ETag') ?? undefined })
        else reject(new HttpError(x.status))
      }
      x.onerror = () => (end(), reject(new TypeError('Network error')))
      kick()
      x.send(body)
    }),
}

const online = () =>
  navigator.onLine
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        const on = () => (window.removeEventListener('online', on), resolve())
        window.addEventListener('online', on)
      })

const memory = {
  get: (id: string) => {
    try {
      return localStorage.getItem(`tabi.up.${id}`)
    } catch {
      return null
    }
  },
  set: (id: string, uploadId: string) => {
    try {
      localStorage.setItem(`tabi.up.${id}`, uploadId)
    } catch {
      // private mode: resuming after a reload is lost, everything else still works
    }
  },
  clear: (id: string) => {
    try {
      localStorage.removeItem(`tabi.up.${id}`)
    } catch {
      // nothing stored
    }
  },
}

const slot = limiter(PUTS_AT_ONCE)
const deps = (tripId: string): Deps => ({ api: apiFor(tripId), transport, slot, online, sleep, memory })
const prepSlot = limiter(2) // decoding a big photo takes a lot of memory, so only two at a time

async function photoId(b: Batch, s: Source) {
  const bytes = new TextEncoder().encode(`${b.tripId}|${b.uid}|${s.identity}`)
  if (crypto.subtle) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    return Array.from(h.slice(0, 10), (x) => x.toString(16).padStart(2, '0')).join('')
  }
  let h = 5381
  for (const x of bytes) h = ((h << 5) + h + x) >>> 0
  return `p${h.toString(16)}${bytes.length.toString(16)}`.padEnd(12, '0')
}

const sentences = (e: unknown) => {
  if (e instanceof ApiError) return e.message
  if (e instanceof HttpError) return e.status === 403 ? 'The storage service refused the upload. Check the bucket settings (CORS).' : `The storage service answered ${e.status}`
  if (e instanceof TypeError) return 'The connection dropped'
  return e instanceof Error && e.message ? e.message : 'Something went wrong'
}

// ---- running one photo ----

async function run(e: Entry) {
  const ctl = new AbortController()
  e.ctl = ctl
  const { signal } = ctl
  const b = e.batch
  const s = e.source
  const touch = (patch: Partial<Entry>) => (Object.assign(e, patch), emit())
  try {
    touch({ status: 'preparing', note: undefined, error: undefined })
    e.id ??= await photoId(b, s)
    if (b.has(e.id)) {
      entries.delete(e.n)
      doneBytes += s.size
      tallies.skipped++
      return
    }

    // A viewing copy and thumbnail are made from the whole file where that is cheap (a local file is not read into memory;
    // a Drive file is downloaded once and then reused for the upload). Otherwise only the start of the file is read, for its metadata.
    const body = (await s.whole?.(signal)) ?? null
    const prep = await prepSlot(async () => prepareForBucket(body ?? (await s.read(0, Math.min(s.size, 1 << 20), signal)), s.name, s.modified), signal)
    const read = body ? async (a: number, z: number) => body.slice(a, z) : s.read

    touch({ status: 'uploading', sent: 0 })
    const type = contentTypeFor(s.name, s.type)
    const result = await uploadFile(
      { photoId: e.id, size: s.size, read, name: s.name, type, preview: prep.preview, signal, onProgress: (n) => touch({ sent: n, note: undefined }), onStatus: (note) => touch({ note }) },
      deps(b.tripId),
    )

    touch({ status: 'saving', sent: s.size })
    let { lat, lon } = prep
    let locSource: Photo['locSource'] = lat !== undefined ? 'photo' : undefined
    if (lat === undefined && b.idea?.lat !== undefined) {
      lat = b.idea.lat
      lon = b.idea.lon
      locSource = 'idea'
    } else if (lat === undefined && Date.now() - prep.takenAt < 15 * 60_000) {
      const h = await b.locate()
      if (h) {
        lat = h.lat
        lon = h.lon
        locSource = 'device'
      }
    }
    const day = dayOf(prep.takenAt, b.timezone)
    savePhoto(b.tripId, e.id, {
      key: result.key,
      ...(result.previewKey ? { previewKey: result.previewKey } : {}),
      name: s.name,
      thumb: prep.thumb,
      w: prep.w,
      h: prep.h,
      bytes: s.size,
      ...(b.category === 'Auto' ? { category: 'Photos', autoSort: true } : { category: b.category }),
      caption: b.caption,
      takenAt: prep.takenAt,
      day,
      city: b.idea?.city ?? b.cityOn(day),
      ...(lat !== undefined ? { lat, lon, locSource } : {}),
      ...(b.idea ? { place: b.idea.placeName || b.idea.title, ideaId: b.idea.id } : {}),
      ...(prep.camera ? { camera: prep.camera } : {}),
      ...(prep.video ? { video: true, ...(prep.duration ? { duration: Math.round(prep.duration) } : {}) } : {}),
      uploaderId: b.uid,
      uploaderName: b.uploaderName,
      createdAt: Date.now(),
    } as Omit<Photo, 'id'>)

    // finished: keep only the totals, so a 6,000 photo import does not keep 6,000 rows around
    entries.delete(e.n)
    doneBytes += s.size
    tallies.done++
    finishedBatch = { count: finishedBatch.count + 1, bytes: finishedBatch.bytes + s.size, tripId: b.tripId, name: '' }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (entries.has(e.n)) touch({ status: paused ? 'paused' : 'queued', note: undefined })
      return
    }
    // the storage service was only busy: wait a little and go again, instead of leaving it for a manual retry
    if (err instanceof ApiError && (err.status === 429 || err.status === 503) && (e.tries ?? 0) < 5) {
      e.tries = (e.tries ?? 0) + 1
      touch({ status: 'preparing', note: 'Busy, trying again in a moment', error: undefined })
      await new Promise((r) => setTimeout(r, 3000 * e.tries!))
      if (entries.has(e.n)) touch({ status: 'queued', note: undefined })
      return
    }
    touch({ status: 'failed', error: sentences(err), note: undefined })
  } finally {
    e.ctl = undefined
  }
}

let running = 0
function pump() {
  if (!paused) {
    for (const e of entries.values()) {
      if (running >= FILES_AT_ONCE) break
      if (e.status !== 'queued' || e.ctl) continue
      running++
      void run(e).finally(() => (running--, pump()))
    }
  }
  guard()
  emit()
  if (running === 0 && !hasWork()) finish()
}

const hasWork = () => [...entries.values()].some((e) => e.status === 'queued' || e.status === 'paused')

function finish() {
  if (finishedBatch.count > 0) {
    const f = [...entries.values()].filter((e) => e.status === 'failed').length
    const gb = finishedBatch.bytes / 1e9
    toast(`${finishedBatch.count} ${finishedBatch.count === 1 ? 'photo' : 'photos'} uploaded (${gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(finishedBatch.bytes / 1e6)} MB`})${f ? `, ${f} failed` : ''}`, f ? 'error' : undefined)
    onFinished.forEach((fn) => fn(finishedBatch.tripId))
    finishedBatch = { count: 0, bytes: 0, tripId: '', name: '' }
  }
}

const onFinished = new Set<(tripId: string) => void>()
export const afterUploads = (fn: (tripId: string) => void) => (onFinished.add(fn), () => void onFinished.delete(fn))

// ---- keeping the device awake and the page open while photos are going up ----

let wake: { release(): Promise<void> } | null = null
const leaving = (e: BeforeUnloadEvent) => (e.preventDefault(), (e.returnValue = ''))
function guard() {
  const busy = running > 0 && !paused
  if (busy && !wake && 'wakeLock' in navigator) {
    ;(navigator as unknown as { wakeLock: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock.request('screen').then((w) => (wake = w), () => {})
  } else if (!busy && wake) {
    void wake.release().catch(() => {})
    wake = null
  }
  window.removeEventListener('beforeunload', leaving)
  if (busy || hasWork()) window.addEventListener('beforeunload', leaving)
}
if (typeof document !== 'undefined') {
  // the wake lock is dropped when the tab is hidden; take it again on return
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && (wake = null, guard()))
  window.addEventListener('online', () => emit(true))
  window.addEventListener('offline', () => emit(true))
}

// ---- what the page calls ----

export function enqueue(batch: Batch, sources: Source[]) {
  if (!sources.length) return
  for (const source of sources) {
    const n = ++counter
    entries.set(n, { n, name: source.name, size: source.size, sent: 0, status: 'queued', batch, source })
    tallies.total++
  }
  paused = false
  pump()
}

export function pause() {
  paused = true
  for (const e of entries.values()) e.ctl?.abort()
  for (const e of entries.values()) if (e.status === 'queued') e.status = 'paused'
  emit(true)
}

export function resume() {
  paused = false
  for (const e of entries.values()) if (e.status === 'paused') e.status = 'queued'
  pump()
}

export function retryFailed() {
  for (const e of entries.values()) if (e.status === 'failed') Object.assign(e, { status: 'queued', error: undefined, sent: 0 })
  paused = false
  pump()
}

// Stops everything and tells the bucket to throw away the half-sent files.
export function cancelAll() {
  const gone = [...entries.values()]
  paused = true
  for (const e of gone) e.ctl?.abort()
  for (const e of gone) {
    const uploadId = e.id ? memory.get(e.id) : null
    if (e.id && uploadId) {
      void apiFor(e.batch.tripId).abort({ photoId: e.id, name: e.name, uploadId }).catch(() => {})
      memory.clear(e.id)
    }
    entries.delete(e.n)
  }
  paused = false
  tallies = { total: 0, done: 0, skipped: 0 }
  doneBytes = 0
  finishedBatch = { count: 0, bytes: 0, tripId: '', name: '' }
  samples.length = 0
  pump()
  emit(true)
}

// When the queue is empty and nothing is running, forget the totals so the next batch starts from zero.
export function clearFinished() {
  if (running > 0 || hasWork()) return
  if (![...entries.values()].some((e) => e.status === 'failed')) {
    tallies = { total: 0, done: 0, skipped: 0 }
    doneBytes = 0
    samples.length = 0
  }
  emit(true)
}
