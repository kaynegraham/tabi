import { apiFetch } from './api'
import type { Photo } from '../types'

// The browser's side of the R2 photo bucket: asks /api/photos for signed links, never holds a bucket credential.

export interface Config {
  enabled: boolean
  maxFileBytes: number
  partSize: number
}

let config: Promise<Config> | undefined
// Is photo storage set up on this site? Asked once. When it is not, the app keeps the old small-photo behaviour.
export function storageConfig(): Promise<Config> {
  config ??= apiFetch('/api/photos')
    .then((r) => (r.ok ? (r.json() as Promise<Config>) : { enabled: false, maxFileBytes: 0, partSize: 0 }))
    .catch(() => {
      config = undefined // offline or a blip: ask again next time rather than switching storage off for the session
      return { enabled: false, maxFileBytes: 0, partSize: 0 }
    })
  return config
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

// One membership check per trip, then a signed pass the server accepts for half an hour. Every request waits for it, so a
// big upload sends one check to the database instead of hundreds.
const passes = new Map<string, { token: string; until: number }>()
const getting = new Map<string, Promise<string>>()

async function passFor(tripId: string, fresh = false): Promise<string> {
  const have = passes.get(tripId)
  if (!fresh && have && have.until > Date.now()) return have.token
  let pending = getting.get(tripId)
  if (!pending) {
    pending = send<{ pass: string }>({ action: 'pass', tripId }, '')
      .then(({ pass }) => (passes.set(tripId, { token: pass, until: Date.now() + 25 * 60_000 }), pass))
      .finally(() => getting.delete(tripId))
    getting.set(tripId, pending)
  }
  return pending
}

async function send<T>(body: Record<string, unknown>, pass: string): Promise<T> {
  const res = await apiFetch('/api/photos', { method: 'POST', headers: { 'content-type': 'application/json', ...(pass ? { 'x-tabi-pass': pass } : {}) }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new ApiError(data.error ?? `Photo storage answered ${res.status}`, res.status)
  return data
}

export async function call<T>(body: Record<string, unknown>): Promise<T> {
  const tripId = typeof body.tripId === 'string' ? body.tripId : ''
  if (!tripId) return send<T>(body, '')
  return send<T>(body, await passFor(tripId))
}

export const trackedUsage = (tripId: string) => call<{ bytes: number; files: number }>({ action: 'usage', tripId })

// Best effort: a photo whose files linger in the bucket is only wasted space, never a broken app.
export const deleteFiles = (tripId: string, photoId?: string) =>
  call({ action: 'remove', tripId, ...(photoId ? { photoId } : {}) }).catch(() => {})

// ---- viewing ----

// Signed links stay valid for a day or more. Ask for them in batches and keep them for a few hours.
const TTL = 6 * 3600_000
const links = new Map<string, { url: string; until: number }>()
const waiting = new Map<string, { resolve: (u: string) => void; reject: (e: unknown) => void }[]>()
let timer: ReturnType<typeof setTimeout> | undefined
let pendingTrip = ''

function flush() {
  timer = undefined
  const tripId = pendingTrip
  const keys = [...waiting.keys()]
  if (!keys.length) return
  const asked = new Map(waiting)
  waiting.clear()
  for (let i = 0; i < keys.length; i += 60) {
    const part = keys.slice(i, i + 60)
    call<{ urls: Record<string, string> }>({ action: 'get', tripId, keys: part })
      .then(({ urls }) => {
        for (const k of part) {
          const url = urls[k]
          if (url) links.set(k, { url, until: Date.now() + TTL })
          for (const w of asked.get(k) ?? []) (url ? w.resolve(url) : w.reject(new Error('No link')))
        }
      })
      .catch((e) => part.forEach((k) => (asked.get(k) ?? []).forEach((w) => w.reject(e))))
  }
}

export function signedUrl(tripId: string, key: string): Promise<string> {
  const hit = links.get(key)
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.url)
  return new Promise((resolve, reject) => {
    if (pendingTrip && pendingTrip !== tripId) flush()
    pendingTrip = tripId
    waiting.set(key, [...(waiting.get(key) ?? []), { resolve, reject }])
    timer ??= setTimeout(flush, 30)
  })
}

// A link that downloads the original under its own file name.
export async function originalDownload(tripId: string, p: Photo): Promise<string> {
  if (!p.key) throw new Error('No original')
  const { urls } = await call<{ urls: Record<string, string> }>({ action: 'get', tripId, keys: [p.key], download: p.name || `tabi-${p.day}-${p.id}` })
  return urls[p.key]
}

// a video's still image is its poster frame, never the video file itself
const viewKey = (p: Photo) => (p.video ? p.previewKey : (p.previewKey ?? p.key))

// An address the browser can show: a photo kept in the database is its own data, one in the bucket needs a link.
export async function viewUrl(tripId: string, p: Photo): Promise<string> {
  if (p.src) return p.src
  const k = viewKey(p)
  return k ? signedUrl(tripId, k) : p.thumb
}

// What a video player plays: the copy made for browsers where there is one, otherwise the original as it was filmed.
export async function videoUrl(tripId: string, p: Photo): Promise<string> {
  const k = p.videoKey ?? p.key
  if (!k) throw new Error('No video')
  return signedUrl(tripId, k)
}

// The same, as a blob URL, for drawing onto a canvas (a postcard) without tainting it.
export async function viewBlob(tripId: string, p: Photo): Promise<string> {
  const url = await viewUrl(tripId, p)
  if (url.startsWith('data:')) return url
  const res = await fetch(url)
  if (!res.ok) throw new Error('Could not load the photo')
  return URL.createObjectURL(await res.blob())
}
