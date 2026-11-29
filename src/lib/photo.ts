import { realGps } from './photoPlace'
import exifr from 'exifr'
import { isHeic, isRaw, isVideo } from '../../api/_lib/formats'
import { readVideoMeta } from './videoMeta'
import { exifTiffFromHeif } from './heifExif'
import { embeddedJpegs } from './rawPreview'

const squash = (bmp: ImageBitmap, edge: number, quality: number) => {
  const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return { url: c.toDataURL('image/jpeg', quality), w: c.width, h: c.height }
}

// Shrinks a photo to a small JPEG so a few fit inside one Firestore document and still work offline.
export async function shrink(file: File, edge = 960, quality = 0.72): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const out = squash(bmp, edge, quality).url
  bmp.close()
  return out
}

export interface Processed {
  src: string
  thumb: string
  w: number
  h: number
  bytes: number
  takenAt: number
  lat?: number
  lon?: number
  camera?: string
}

// A full-size copy plus a thumbnail, and whatever the photo says about when and where it was taken.
// Resizing drops the metadata, so it is read from the original file first.
export async function processPhoto(file: File): Promise<Processed> {
  let meta: { DateTimeOriginal?: Date; latitude?: number; longitude?: number; Make?: string; Model?: string } = {}
  const want = { gps: true, pick: ['DateTimeOriginal', 'latitude', 'longitude', 'Make', 'Model'] }
  if (isHeic(file.name, file.type)) {
    try {
      const tiff = exifTiffFromHeif(new Uint8Array(await file.arrayBuffer()))
      if (tiff) meta = (await exifr.parse(tiff, want)) ?? {}
    } catch {
      // fall through to the normal reader
    }
  }
  if (!meta.DateTimeOriginal) {
    try {
      meta = { ...(await exifr.parse(file, want)), ...meta }
    } catch {
      // no readable metadata
    }
  }
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  let full = squash(bmp, 1280, 0.74)
  if (full.url.length > 700_000) full = squash(bmp, 1024, 0.6)
  const thumb = squash(bmp, 360, 0.7)
  bmp.close()
  const camera = [meta.Make, meta.Model].filter(Boolean).join(' ').replace(/^(\S+) \1/i, '$1') || undefined
  return {
    src: full.url,
    thumb: thumb.url,
    w: full.w,
    h: full.h,
    bytes: Math.round(full.url.length * 0.75),
    takenAt: meta.DateTimeOriginal instanceof Date ? meta.DateTimeOriginal.getTime() : file.lastModified || Date.now(),
    lat: realGps(meta.latitude, meta.longitude) ? meta.latitude : undefined,
    lon: realGps(meta.latitude, meta.longitude) ? meta.longitude : undefined,
    camera,
  }
}

export interface Prepared {
  // a viewable JPEG of the photo, and a small one for the grid; absent only when nothing in the file could be decoded.
  // Such a photo is still stored whole, it just shows a plain tile.
  preview?: Blob
  thumb: string
  w: number
  h: number
  takenAt: number
  lat?: number
  lon?: number
  camera?: string
  video?: boolean
  // seconds
  duration?: number
}

const toBlob = (c: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/jpeg', quality))

// RAW files are decoded from the JPEG the camera embedded; it is stored unrotated, so the RAW's own orientation applies.
const MAX_RAW_SCAN = 400 * 1024 * 1024

interface Decoded {
  bmp: ImageBitmap
  orientation: number
}

async function decode(file: Blob, name: string, orientation: number): Promise<Decoded | null> {
  // JPG, PNG, WebP, AVIF and, in Safari, HEIC are decoded by the browser itself.
  try {
    return { bmp: await createImageBitmap(file, { imageOrientation: 'from-image' }), orientation: 1 }
  } catch {
    // fall through to the format-specific routes
  }
  if (isHeic(name, file.type)) {
    try {
      const { heicTo } = await import('heic-to') // a few MB, fetched only when a HEIC photo needs it
      return { bmp: await heicTo({ blob: file, type: 'bitmap' }), orientation: 1 }
    } catch {
      // not a HEIC it can read
    }
  }
  if (isRaw(name) || file.type.startsWith('image/x-') || !file.type) {
    if (file.size > MAX_RAW_SCAN) return null
    const bytes = new Uint8Array(await file.arrayBuffer())
    for (const c of embeddedJpegs(bytes).slice(0, 4)) {
      try {
        const jpeg = new Blob([bytes.subarray(c.start, c.end)], { type: 'image/jpeg' })
        return { bmp: await createImageBitmap(jpeg, { imageOrientation: 'none' }), orientation }
      } catch {
        // try the next one
      }
    }
  }
  return null
}

// Draws the bitmap at most `edge` px on its long side, turned upright according to its EXIF orientation (1 to 8).
function render(bmp: ImageBitmap, orientation: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height))
  const dw = Math.max(1, Math.round(bmp.width * scale))
  const dh = Math.max(1, Math.round(bmp.height * scale))
  const c = document.createElement('canvas')
  const swap = orientation >= 5
  c.width = swap ? dh : dw
  c.height = swap ? dw : dh
  const ctx = c.getContext('2d')!
  const t: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, dw, 0],
    3: [-1, 0, 0, -1, dw, dh],
    4: [1, 0, 0, -1, 0, dh],
    5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, dh, 0],
    7: [0, -1, -1, 0, dh, dw],
    8: [0, -1, 1, 0, 0, dw],
  }
  if (t[orientation]) ctx.transform(...t[orientation])
  ctx.drawImage(bmp, 0, 0, dw, dh)
  return c
}

// For photos that go to the bucket whole: reads the time, place and camera from the original, and makes a viewing copy
// and a thumbnail. The original itself is never changed or re-encoded. Decoding is the memory-hungry step on a phone, so it
// happens once per photo and the pixels are released straight away.
// A poster frame and thumbnail from a video, taken a little way in so it is not a black first frame. The browser decodes it, so a
// format it cannot play (HEVC in Chrome, say) gives nothing and the video shows as a plain tile.
async function videoPoster(file: Blob): Promise<{ preview?: Blob; thumb: string; w: number; h: number; duration?: number }> {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'metadata'
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), 20_000)
      v.onloadedmetadata = () => {
        v.currentTime = Math.min(1, (v.duration || 2) / 10)
      }
      v.onseeked = () => (clearTimeout(t), resolve())
      v.onerror = () => (clearTimeout(t), reject(new Error('cannot play')))
      v.src = url
    })
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(v.videoWidth * scale))
    c.height = Math.max(1, Math.round(v.videoHeight * scale))
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
    const t = document.createElement('canvas')
    const ts = Math.min(1, 320 / Math.max(c.width, c.height))
    t.width = Math.max(1, Math.round(c.width * ts))
    t.height = Math.max(1, Math.round(c.height * ts))
    t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height)
    return { preview: (await toBlob(c, 0.8)) ?? undefined, thumb: t.toDataURL('image/jpeg', 0.65), w: v.videoWidth, h: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : undefined }
  } catch {
    return { thumb: '', w: 0, h: 0 }
  } finally {
    v.removeAttribute('src')
    v.load()
    URL.revokeObjectURL(url)
  }
}

export async function prepareForBucket(file: Blob, name: string, fallbackTime = Date.now()): Promise<Prepared> {
  if (isVideo(name, (file as File).type)) {
    // when and where from the movie's own atoms (the whole file when it is local, the start of it otherwise), then a poster frame
    const meta = await readVideoMeta(async (a, z) => new Uint8Array(await file.slice(a, z).arrayBuffer()), file.size)
    const poster = await videoPoster(file)
    return { preview: poster.preview, thumb: poster.thumb, w: poster.w, h: poster.h, takenAt: meta.takenAt ?? fallbackTime, lat: meta.lat, lon: meta.lon, video: true, duration: meta.duration ?? poster.duration }
  }
  let meta: { DateTimeOriginal?: Date; CreateDate?: Date; latitude?: number; longitude?: number; Make?: string; Model?: string; Orientation?: number | string } = {}
  const want = { gps: true, translateValues: false, pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude', 'Make', 'Model', 'Orientation'] }
  // .heif and .hif from some cameras are not recognised as HEIC by the metadata reader, so their date would be lost: read the EXIF block directly
  if (isHeic(name, (file as File).type)) {
    try {
      const tiff = exifTiffFromHeif(new Uint8Array(await file.arrayBuffer()))
      if (tiff) meta = (await exifr.parse(tiff, want)) ?? {}
    } catch {
      // fall through to the normal reader
    }
  }
  if (!meta.DateTimeOriginal && !meta.CreateDate) {
    try {
      meta = { ...(await exifr.parse(file, want)), ...meta }
    } catch {
      // no readable metadata
    }
  }
  const when = meta.DateTimeOriginal instanceof Date ? meta.DateTimeOriginal : meta.CreateDate instanceof Date ? meta.CreateDate : undefined
  const camera = [meta.Make, meta.Model].filter(Boolean).join(' ').replace(/^(\S+) \1/i, '$1') || undefined
  const out: Prepared = {
    thumb: '',
    w: 0,
    h: 0,
    takenAt: when ? when.getTime() : fallbackTime,
    lat: realGps(meta.latitude, meta.longitude) ? meta.latitude : undefined,
    lon: realGps(meta.latitude, meta.longitude) ? meta.longitude : undefined,
    camera,
  }
  const o = typeof meta.Orientation === 'number' && meta.Orientation >= 1 && meta.Orientation <= 8 ? meta.Orientation : 1
  try {
    const d = await decode(file, name, o)
    if (d) {
      try {
        const view = render(d.bmp, d.orientation, 2048)
        out.w = view.width
        out.h = view.height
        out.preview = (await toBlob(view, 0.82)) ?? undefined
        // the thumbnail comes from the smaller copy, far cheaper than from the full-size bitmap
        const t = document.createElement('canvas')
        const ts = Math.min(1, 320 / Math.max(view.width, view.height))
        t.width = Math.max(1, Math.round(view.width * ts))
        t.height = Math.max(1, Math.round(view.height * ts))
        t.getContext('2d')!.drawImage(view, 0, 0, t.width, t.height)
        out.thumb = t.toDataURL('image/jpeg', 0.65)
        view.width = view.height = t.width = t.height = 0
      } finally {
        d.bmp.close()
      }
    }
  } catch {
    // nothing decodable; stored without a preview
  }
  return out
}
