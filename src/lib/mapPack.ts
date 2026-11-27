import type { Coords } from './geo'
import { MAP_CACHE, OFM, PACK_KEY, cachedFetch, readPack, savePack, styleUrl, type Pack, type TileJson } from './mapStyle'

const tileXY = (lat: number, lon: number, z: number) => {
  const n = 2 ** z
  const x = Math.floor(((lon + 180) / 360) * n)
  const y = Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n)
  return [Math.min(n - 1, Math.max(0, x)), Math.min(n - 1, Math.max(0, y))] as const
}

export type Detail = 'standard' | 'detailed'

// Zoom levels and how many tiles around each place to keep: wide and shallow out to street level close in.
// Standard keeps street level only for the tile each place sits in; detailed also keeps its neighbours.
const levels = (detail: Detail): { z: number; radius: number }[] => [
  { z: 5, radius: 0 },
  { z: 7, radius: 0 },
  { z: 9, radius: 1 },
  { z: 11, radius: 1 },
  { z: 12, radius: 1 },
  { z: 13, radius: 1 },
  { z: 14, radius: detail === 'detailed' ? 1 : 0 },
]

// Dense city tiles run to about 300 KB, outer ones far less.
export const AVG_TILE_BYTES = 200_000

export function tileList(points: Coords[], detail: Detail = 'standard') {
  const seen = new Set<string>()
  const list: { z: number; x: number; y: number }[] = []
  for (const p of points) {
    for (const { z, radius } of levels(detail)) {
      const [cx, cy] = tileXY(p.lat, p.lon, z)
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          const key = `${z}/${cx + dx}/${cy + dy}`
          if (!seen.has(key)) {
            seen.add(key)
            list.push({ z, x: cx + dx, y: cy + dy })
          }
        }
      }
    }
  }
  return list
}

interface StyleJson {
  sprite?: string
  glyphs?: string
  layers: { layout?: { 'text-font'?: string[] } }[]
}

export interface Progress {
  done: number
  total: number
  bytes: number
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>, signal: AbortSignal) {
  const queue = [...items]
  await Promise.all(
    Array.from({ length: Math.min(size, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined && !signal.aborted; item = queue.shift()) await fn(item)
    }),
  )
}

// Saves the map for the given places so it works with no signal.
export async function downloadPack(points: Coords[], detail: Detail, onProgress: (p: Progress) => void, signal: AbortSignal): Promise<Pack> {
  const tilejson = (await (await fetch(`${OFM}/planet`, { signal })).json()) as TileJson
  const cache = await caches.open(MAP_CACHE)

  const urls: string[] = []
  for (const theme of ['dark', 'light'] as const) {
    const style = (await (await cachedFetch(styleUrl(theme))).json()) as StyleJson
    if (style.sprite) for (const s of ['.json', '.png', '@2x.json', '@2x.png']) urls.push(style.sprite + s)
    if (style.glyphs) {
      const fonts = new Set(style.layers.map((l) => l.layout?.['text-font']?.join(',')).filter(Boolean) as string[])
      for (const f of fonts) for (const range of ['0-255', '256-511', '8192-8447']) urls.push(style.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', range))
    }
  }
  for (const t of tileList(points, detail)) urls.push(tilejson.tiles[0].replace('{z}', String(t.z)).replace('{x}', String(t.x)).replace('{y}', String(t.y)))
  const unique = [...new Set(urls)]

  const progress: Progress = { done: 0, total: unique.length, bytes: 0 }
  onProgress({ ...progress })
  let tiles = 0
  await pool(
    unique,
    6,
    async (url) => {
      for (let attempt = 0; attempt < 3 && !signal.aborted; attempt++) {
        try {
          const res = await fetch(url, { signal })
          if (res.ok) {
            const size = (await res.clone().arrayBuffer()).byteLength
            await cache.put(url, res)
            progress.bytes += size
            if (url.endsWith('.pbf') && url.includes('/planet/')) tiles++
            break
          }
          if (res.status === 404 || res.status === 403) break
        } catch (e) {
          if (signal.aborted) throw e
        }
      }
      progress.done++
      onProgress({ ...progress })
    },
    signal,
  )
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')

  const pack: Pack = { at: Date.now(), tiles, bytes: progress.bytes, tilejson }
  savePack(pack)
  return pack
}

export async function removePack() {
  await caches.delete(MAP_CACHE)
  try {
    localStorage.removeItem(PACK_KEY)
  } catch {
    // storage unavailable
  }
}

export { readPack }
