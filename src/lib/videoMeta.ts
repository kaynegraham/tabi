// When and where a video was taken, read from its MP4 / QuickTime atoms. Works in the browser (on a File) and in Node (on a file on
// disk), because it only asks for byte ranges. The movie header (`moov`) can be at the very end of a big file, so it is found by
// hopping from atom to atom rather than reading the start.

export interface VideoMeta {
  // when it was taken, in ms since 1970. The iPhone "creation date" carries the local time zone, so it is preferred.
  takenAt?: number
  duration?: number
  lat?: number
  lon?: number
}

export type Reader = (start: number, end: number) => Promise<Uint8Array>

const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)
const str = (b: Uint8Array, a: number, n: number) => String.fromCharCode(...b.subarray(a, a + n))
const MAC_TO_UNIX = 2082844800 // seconds from 1904 to 1970

// ISO 6709 as phones write it: +35.6595+139.7005+012.000/
function iso6709(s: string): { lat: number; lon: number } | null {
  const m = /^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(s.trim())
  if (!m) return null
  const lat = Number(m[1])
  const lon = Number(m[2])
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}

// Atoms inside a buffer: [size][type][payload]
function* atoms(b: Uint8Array, start = 0, end = b.length) {
  let o = start
  while (o + 8 <= end) {
    let size = dv(b).getUint32(o)
    const type = str(b, o + 4, 4)
    let head = 8
    if (size === 1) {
      size = Number(dv(b).getBigUint64(o + 8))
      head = 16
    } else if (size === 0) size = end - o
    if (size < head || o + size > end) return
    yield { type, start: o + head, end: o + size }
    o += size
  }
}

function parseMoov(b: Uint8Array): VideoMeta {
  const out: VideoMeta = {}
  let created: number | undefined
  const view = dv(b)

  const visit = (start: number, end: number) => {
    for (const a of atoms(b, start, end)) {
      if (a.type === 'mvhd') {
        const v = b[a.start]
        const ts = v === 1 ? view.getUint32(a.start + 4 + 16) : view.getUint32(a.start + 4 + 8)
        const dur = v === 1 ? Number(view.getBigUint64(a.start + 4 + 20)) : view.getUint32(a.start + 4 + 12)
        const c = v === 1 ? Number(view.getBigUint64(a.start + 4)) : view.getUint32(a.start + 4)
        if (ts > 0) out.duration = dur / ts
        if (c > MAC_TO_UNIX + 86400) created = (c - MAC_TO_UNIX) * 1000
      }
      // Android and older phones: a plain "©xyz" location atom
      if (a.type === '\u00a9xyz') {
        const p = iso6709(str(b, a.start + 4, Math.min(40, a.end - a.start - 4)))
        if (p) Object.assign(out, p)
      }
      // a user-data container, which can hold either of the above and the named values below
      if (a.type === 'udta') visit(a.start, a.end)
      // iPhone and Final Cut: named values in meta/keys + ilst (meta is a "full" atom, so its children start 4 bytes in)
      if (a.type === 'meta') {
        const keys: string[] = []
        const inner = a.start + 4
        for (const m of atoms(b, inner, a.end)) {
          if (m.type !== 'keys') continue
          const count = view.getUint32(m.start + 4)
          let o = m.start + 8
          for (let i = 0; i < count && o + 8 <= m.end; i++) {
            const size = view.getUint32(o)
            keys.push(str(b, o + 8, Math.max(0, size - 8)))
            o += size
          }
        }
        for (const m of atoms(b, inner, a.end)) {
          if (m.type !== 'ilst') continue
          for (const item of atoms(b, m.start, m.end)) {
            const name = keys[view.getUint32(item.start - 4) - 1] ?? '' // the item type field holds the 1-based key number
            for (const d of atoms(b, item.start, item.end)) {
              if (d.type !== 'data') continue
              const value = str(b, d.start + 8, d.end - d.start - 8)
              if (name === 'com.apple.quicktime.creationdate') {
                const t = Date.parse(value.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))
                if (Number.isFinite(t)) created = t
              }
              if (name === 'com.apple.quicktime.location.ISO6709') {
                const p = iso6709(value)
                if (p) Object.assign(out, p)
              }
            }
          }
        }
      }
    }
  }
  visit(0, b.length)
  if (created !== undefined) out.takenAt = created
  return out
}

export async function readVideoMeta(read: Reader, size: number): Promise<VideoMeta> {
  try {
    let o = 0
    for (let hops = 0; hops < 64 && o + 8 <= size; hops++) {
      const head = await read(o, Math.min(size, o + 16))
      if (head.length < 8) break
      let len = dv(head).getUint32(0)
      const type = str(head, 4, 4)
      if (len === 1 && head.length >= 16) len = Number(dv(head).getBigUint64(8))
      else if (len === 0) len = size - o
      if (len < 8) break
      if (type === 'moov') {
        if (len > 64 * 1024 * 1024) break
        return parseMoov((await read(o + 8, o + len)).slice())
      }
      o += len
    }
  } catch {
    // not an MP4 or QuickTime file, or damaged: no metadata
  }
  return {}
}
