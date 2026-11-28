import { collection, getDocs } from 'firebase/firestore'
import { db } from '../store'
import { dropToken, googleConfigured, googleToken, hasToken } from './google'
import { cached, remember } from './geo'
import { viewUrl } from './photoStore'
import type { Photo } from '../types'

// Backs a trip up into the signed-in person's own Google Drive: every photo as a real image file, the trip log as
// text, and a JSON snapshot of the plan. The narrow drive.file scope means Tabi can only see files it made itself,
// so it needs no Google security review, and each person's backup lives in their own account, not on the server.
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FOLDER = 'application/vnd.google-apps.folder'

export const driveConfigured = googleConfigured
export const driveReady = () => hasToken(SCOPE)

export interface DriveState {
  folderId: string
  photosId: string
  logId: string
  at: number
  photos: number
  uploaded: number
  // photos in photo storage with no viewing copy (a RAW or HEIC the browser could not decode); their originals are safe in storage
  skipped?: number
}

const key = (tripId: string) => `tabi:drive:${tripId}`
export const driveState = (tripId: string) => cached<DriveState>(key(tripId))
export const forgetDrive = (tripId: string) => {
  try {
    localStorage.removeItem(key(tripId))
  } catch {
    // storage unavailable
  }
  dropToken(SCOPE)
}
export const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`

class DriveError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

async function call<T>(url: string, init: RequestInit = {}, retry = true): Promise<T> {
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${await googleToken(SCOPE)}`, ...init.headers } })
  if (res.status === 401 && retry) {
    dropToken(SCOPE)
    return call(url, init, false)
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } }).error?.message ?? `Google Drive error ${res.status}`
    throw new DriveError(res.status === 403 && /not been used|disabled/i.test(msg) ? 'Google Drive API is not enabled for this app yet.' : msg, res.status)
  }
  return body as T
}

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const q = (s: string) => encodeURIComponent(s)
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

async function list(query: string, fields = 'files(id,name,appProperties)') {
  const out: { id: string; name: string; appProperties?: Record<string, string> }[] = []
  let page = ''
  do {
    const r = await call<{ files: typeof out; nextPageToken?: string }>(`${API}/files?q=${q(query)}&fields=nextPageToken,${fields}&pageSize=1000&spaces=drive${page ? `&pageToken=${page}` : ''}`)
    out.push(...r.files)
    page = r.nextPageToken ?? ''
  } while (page)
  return out
}

async function exists(id: string) {
  try {
    const f = await call<{ trashed?: boolean }>(`${API}/files/${id}?fields=trashed`)
    return !f.trashed
  } catch (e) {
    if (e instanceof DriveError && e.status === 404) return false
    throw e
  }
}

async function ensureFolder(name: string, parent: string | null, props: Record<string, string>) {
  const [prop] = Object.entries(props)
  const found = await list(`mimeType='${FOLDER}' and trashed=false and appProperties has { key='${prop[0]}' and value='${esc(prop[1])}' }${parent ? ` and '${parent}' in parents` : ''}`)
  if (found[0]) return found[0].id
  const made = await call<{ id: string }>(`${API}/files?fields=id`, json({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}), appProperties: props }))
  return made.id
}

async function upload(meta: Record<string, unknown>, body: Blob, fileId?: string) {
  const b = `tabi${crypto.randomUUID().replace(/-/g, '')}`
  const payload = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${body.type || 'application/octet-stream'}\r\n\r\n`, body, `\r\n--${b}--`])
  return call<{ id: string }>(`${UPLOAD}/files${fileId ? `/${fileId}` : ''}?uploadType=multipart&fields=id`, {
    method: fileId ? 'PATCH' : 'POST',
    headers: { 'content-type': `multipart/related; boundary=${b}` },
    body: payload,
  })
}

const blobOf = async (dataUrl: string) => (await fetch(dataUrl)).blob()

// A photo's viewing copy from photo storage, through a short-lived signed link.
async function storedImage(tripId: string, p: Photo) {
  try {
    const res = await fetch(await viewUrl(tripId, p))
    if (!res.ok) throw new Error(`storage answered ${res.status}`)
    return await res.blob()
  } catch (e) {
    // the usual cause is the bucket not allowing this site to read it (CORS), which the R2 bucket tools check
    throw new Error(`Could not read a photo from photo storage (${e instanceof Error ? e.message : 'unknown'}). If this keeps happening, run the R2 bucket tools check from GitHub Actions.`)
  }
}
const clean = (s: string) => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 30)
const rows = async (tripId: string, name: string) => (await getDocs(collection(db, 'trips', tripId, name))).docs.map((d) => ({ id: d.id, ...d.data() }) as Record<string, unknown> & { id: string })

async function pool<T>(items: T[], size: number, fn: (t: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item)
    }),
  )
}

let running = false

export async function backupTrip(tripId: string, tripName: string, onProgress?: (text: string) => void): Promise<DriveState> {
  if (running) throw new Error('A backup is already running.')
  running = true
  try {
    await googleToken(SCOPE)
    onProgress?.('Preparing your Drive folder…')

    const saved = driveState(tripId)
    let folderId = saved?.folderId ?? ''
    if (!folderId || !(await exists(folderId))) {
      const root = await ensureFolder('Tabi backups', null, { tabiRoot: '1' })
      folderId = await ensureFolder(tripName, root, { tabiTrip: tripId })
    }
    const photosId = await ensureFolder('Photos', folderId, { tabiPhotos: tripId })
    const logId = await ensureFolder('Trip log photos', folderId, { tabiLog: tripId })

    onProgress?.('Reading the trip…')
    const [photos, entries, ideas, stops, flights, expenses, packing, members, spots, tips, trains, phrases] = await Promise.all(['photos', 'journal', 'ideas', 'stops', 'flights', 'expenses', 'packing', 'members', 'spots', 'tips', 'trains', 'phrases'].map((n) => rows(tripId, n)))

    const have = new Set((await list(`'${photosId}' in parents and trashed=false`)).map((f) => f.appProperties?.key).filter(Boolean))
    const haveLog = new Set((await list(`'${logId}' in parents and trashed=false`)).map((f) => f.appProperties?.key).filter(Boolean))

    // `read` produces the image when its turn comes, so thousands of photos are never all held in memory at once
    type Job = { name: string; read: () => Promise<Blob>; parent: string; key: string; at: number; description: string }
    const jobs: Job[] = []
    let skipped = 0
    for (const p of photos as unknown as Record<string, never>[]) {
      if (have.has(p.id as string)) continue
      // A photo kept in the database carries its image. One in photo storage (R2) is fetched from there, as its viewing copy:
      // the original can be a RAW or HEIC of tens of megabytes, which does not belong in a browser-run backup.
      const inStorage = !p.src && Boolean(p.key)
      if (!p.src && !(inStorage && p.previewKey)) {
        if (inStorage) skipped++
        continue
      }
      // an undated photo is filed by when it was added, and named so, rather than carrying a camera date that was wrong
      const undated = Boolean((p as { undated?: boolean }).undated)
      const at = (undated ? Number(p.createdAt) : Number(p.takenAt)) || Date.now()
      const iso = new Date(at).toISOString()
      jobs.push({
        name: undated ? `undated_${clean(String(p.category ?? 'photo'))}_${String(p.id).slice(0, 5)}.jpg` : `${iso.slice(0, 10)}_${iso.slice(11, 16).replace(':', '')}_${clean(String(p.category ?? 'photo'))}_${String(p.id).slice(0, 5)}.jpg`,
        read: p.src ? () => blobOf(p.src as string) : () => storedImage(tripId, { ...p, id: p.id } as unknown as Photo),
        parent: photosId,
        key: p.id as string,
        at,
        description: [p.caption, p.place, p.city, p.lat !== undefined ? `${p.lat}, ${p.lon}` : '', p.camera, `Added by ${p.uploaderName}`].filter(Boolean).join(' · '),
      })
    }
    for (const e of entries as unknown as { id: string; photos?: string[]; day: string; authorName: string }[]) {
      ;(e.photos ?? []).forEach((img, n) => {
        const k = `${e.id}-${n + 1}`
        if (!haveLog.has(k)) jobs.push({ name: `${e.day}_${clean(e.authorName)}_${n + 1}.jpg`, read: () => blobOf(img), parent: logId, key: k, at: Date.parse(e.day) || Date.now(), description: `Trip log, ${e.day}, ${e.authorName}` })
      })
    }

    let done = 0
    await pool(jobs, 3, async (j) => {
      const iso = new Date(j.at).toISOString()
      await upload({ name: j.name, parents: [j.parent], description: j.description, createdTime: iso, modifiedTime: iso, appProperties: { key: j.key } }, await j.read())
      onProgress?.(`Uploading photos ${++done} of ${jobs.length}…`)
    })

    onProgress?.('Saving the trip data…')
    const strip = (r: Record<string, unknown>) => {
      const { src: _s, thumb: _t, photos: _p, ...rest } = r
      return rest
    }
    const snapshot = { app: 'tabi', exportedAt: new Date().toISOString(), trip: { id: tripId, name: tripName }, ideas, stops, flights, expenses, packing, members, tips, trains, phrases, spots: spots.map(strip), photos: photos.map(strip), journal: entries.map(strip) }
    const log = (entries as unknown as { day: string; authorName: string; mood: string; text: string }[])
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((e) => `${e.day}  ${e.authorName} ${e.mood}\n${e.text}\n`)
      .join('\n')
    for (const [name, kind, text, type] of [
      ['tabi-trip-data.json', 'data', JSON.stringify(snapshot, null, 2), 'application/json'],
      ['trip-log.txt', 'log', log || 'No trip log entries yet.\n', 'text/plain'],
    ] as const) {
      const [existing] = await list(`'${folderId}' in parents and trashed=false and appProperties has { key='kind' and value='${kind}' }`)
      await upload({ name, ...(existing ? {} : { parents: [folderId], appProperties: { kind } }) }, new Blob([text], { type }), existing?.id)
    }

    const state: DriveState = { folderId, photosId, logId, at: Date.now(), photos: photos.length, uploaded: (saved?.uploaded ?? 0) + jobs.length, ...(skipped ? { skipped } : {}) }
    remember(key(tripId), state)
    return state
  } finally {
    running = false
  }
}

// After new photos are saved: back up quietly if Drive is already connected and the sign-in is still good.
let timer: ReturnType<typeof setTimeout> | undefined
export function backupSoon(tripId: string, tripName: string) {
  if (!driveState(tripId) || !hasToken(SCOPE) || !navigator.onLine) return
  clearTimeout(timer)
  timer = setTimeout(() => backupTrip(tripId, tripName).catch(() => {}), 6000)
}
