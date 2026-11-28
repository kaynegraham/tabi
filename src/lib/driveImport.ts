import { dropToken, googleToken } from './google'
import { isMedia } from '../../api/_lib/formats'
import type { Source } from './uploads'

// Reading photos out of the person's own Google Drive. Their files are fetched by the browser with their own access and
// handed to the same uploader as photos picked from the device, so a Drive import is resumable and checked the same way.

// Read-only, and only while importing. It is separate from the backup access, which can only touch files Tabi made.
export const IMPORT_SCOPE = 'https://www.googleapis.com/auth/drive.readonly'
const API = 'https://www.googleapis.com/drive/v3/files'
const FOLDER = 'application/vnd.google-apps.folder'
// A file this small is downloaded in one go, which also lets a viewing copy be made from it without a second download.
const WHOLE_LIMIT = 64 * 1024 * 1024

export interface DriveEntry {
  id: string
  name: string
  folder: boolean
  size: number
  type: string
  modified: number
  taken?: number
}

interface Raw {
  id: string
  name: string
  mimeType: string
  size?: string
  modifiedTime?: string
  imageMediaMetadata?: { time?: string }
}

class DriveError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// Google's one-hour access runs out during a long import. On a 401 it is asked for again; that opens Google's small
// sign-in window, which the browser only allows right after a tap, so a long import may pause and need "Resume".
async function authed(url: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
  for (let tries = 0; ; tries++) {
    const res = await fetch(url, { ...init, signal, headers: { ...init.headers, authorization: `Bearer ${await googleToken(IMPORT_SCOPE)}` } })
    if (res.status === 401 && tries === 0) {
      dropToken(IMPORT_SCOPE)
      continue
    }
    if (!res.ok && res.status !== 206) {
      const why = res.status === 403 ? 'Google Drive refused (access or quota)' : res.status === 404 ? 'That file is no longer in Drive' : `Google Drive answered ${res.status}`
      throw new DriveError(res.status, why)
    }
    return res
  }
}

const entry = (r: Raw): DriveEntry => ({
  id: r.id,
  name: r.name,
  folder: r.mimeType === FOLDER,
  size: Number(r.size ?? 0),
  type: r.mimeType,
  modified: r.modifiedTime ? Date.parse(r.modifiedTime) : 0,
  taken: r.imageMediaMetadata?.time ? Date.parse(r.imageMediaMetadata.time.replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3').replace(' ', 'T')) || undefined : undefined,
})

export type Place = { kind: 'folder'; id: string } | { kind: 'shared' } | { kind: 'search'; text: string }

// One page of a folder, folders first. Photos are the files whose name or type says so; Google Docs and the like have no size and are left out.
export async function list(place: Place, pageToken?: string, signal?: AbortSignal): Promise<{ items: DriveEntry[]; next?: string }> {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
  const q =
    place.kind === 'folder' ? `'${esc(place.id)}' in parents and trashed=false` : place.kind === 'shared' ? 'sharedWithMe=true and trashed=false' : `name contains '${esc(place.text)}' and trashed=false and mimeType!='${FOLDER}'`
  const params = new URLSearchParams({
    q,
    pageSize: '200',
    orderBy: 'folder,name_natural',
    fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,imageMediaMetadata/time)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    ...(pageToken ? { pageToken } : {}),
  })
  const data = (await (await authed(`${API}?${params}`, {}, signal)).json()) as { files?: Raw[]; nextPageToken?: string }
  const items = (data.files ?? []).map(entry).filter((e) => e.folder || (e.size > 0 && isMedia(e.name, e.type)))
  return { items, next: data.nextPageToken }
}

// Every photo in a folder and the folders under it. Reports as it goes, because a big library takes a while to list.
export async function walk(folderId: string, onCount: (n: number) => void, signal: AbortSignal): Promise<DriveEntry[]> {
  const photos: DriveEntry[] = []
  const queue = [folderId]
  const seen = new Set(queue)
  while (queue.length) {
    const id = queue.shift()!
    let next: string | undefined
    do {
      const page = await list({ kind: 'folder', id }, next, signal)
      for (const e of page.items) {
        if (e.folder) {
          if (!seen.has(e.id)) {
            seen.add(e.id)
            queue.push(e.id)
          }
        } else photos.push(e)
      }
      next = page.next
      onCount(photos.length)
    } while (next)
  }
  return photos
}

const media = (id: string) => `${API}/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`

// A Drive file as an upload source. Parts are fetched with HTTP Range requests, so a 2 GB file is never held in memory.
export function toSource(e: DriveEntry): Source {
  let cached: Promise<Blob> | undefined
  return {
    name: e.name,
    size: e.size,
    type: e.type,
    // the Drive id is what identifies it, so importing the same file twice is recognised
    identity: `drive:${e.id}:${e.size}`,
    modified: e.taken ?? e.modified,
    read: async (start, end, signal) => {
      if (cached) return (await cached).slice(start, end)
      const res = await authed(media(e.id), { headers: { range: `bytes=${start}-${end - 1}` } }, signal)
      const blob = await res.blob()
      // A server that ignores Range sends the whole file with a 200. Take just the part wanted rather than uploading it all as one part.
      if (res.status === 200 && blob.size === e.size) return blob.slice(start, end)
      if (blob.size !== end - start) throw new TypeError('Drive sent a short read')
      return blob
    },
    whole: async (signal) => {
      if (e.size > WHOLE_LIMIT) return null
      cached ??= authed(media(e.id), {}, signal)
        .then((r) => r.blob())
        .then((b) => {
          if (b.size !== e.size) throw new TypeError('Drive sent a short read')
          return new Blob([b], { type: e.type })
        })
      try {
        return await cached
      } catch (err) {
        cached = undefined // let a retry download it again
        throw err
      }
    },
  }
}
