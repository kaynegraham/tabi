import type { StyleSpecification } from 'maplibre-gl'
import { cached, remember } from './geo'

// OpenFreeMap: free vector tiles built from OpenStreetMap, open to browsers, no key.
export const OFM = 'https://tiles.openfreemap.org'
export const MAP_CACHE = 'tabi-map'
export type MapTheme = 'dark' | 'light'
// 'light' and 'dark' are the calm paper and ink maps that match the app; 'street' is the colourful OpenFreeMap style.
export type MapLook = MapTheme | 'street'
export const MAP_LOOKS: MapLook[] = ['light', 'dark', 'street']

const BASE: Record<MapLook, string> = { light: 'positron', dark: 'dark', street: 'liberty' }
export const styleUrl = (look: MapLook) => `${OFM}/styles/${BASE[look]}`

// Washi and Sumi colours laid over the quiet base styles, by layer id, so the map sits in the page instead of on it.
const TINT: Record<MapTheme, { bg: string; water: string; green: string; building: string }> = {
  light: { bg: '#efe9de', water: '#d3dadb', green: '#e2e3d1', building: '#e6dfd2' },
  dark: { bg: '#161614', water: '#1c2326', green: '#1b1f19', building: '#21201c' },
}

function tint(style: StyleSpecification, theme: MapTheme) {
  const t = TINT[theme]
  for (const layer of style.layers) {
    const paint = ((layer as { paint?: Record<string, unknown> }).paint ??= {})
    if (layer.type === 'background') paint['background-color'] = t.bg
    else if (layer.type === 'fill' && /water|ocean|lake|river/.test(layer.id)) paint['fill-color'] = t.water
    else if (layer.type === 'fill' && /park|wood|forest|grass|landcover|landuse_(park|cemetery)/.test(layer.id)) paint['fill-color'] = t.green
    else if (layer.type === 'fill' && /building/.test(layer.id)) paint['fill-color'] = t.building
  }
}

export interface TileJson {
  tiles: string[]
  minzoom?: number
  maxzoom?: number
}

export interface Pack {
  at: number
  tiles: number
  bytes: number
  tilejson: TileJson
}

export const PACK_KEY = 'tabi:mappack'
export const readPack = () => cached<Pack>(PACK_KEY)
export const savePack = (p: Pack) => remember(PACK_KEY, p)

// Online: ask the network and keep a copy. Offline: use the copy.
export async function cachedFetch(url: string): Promise<Response> {
  try {
    const res = await fetch(url)
    if (res.ok) {
      caches.open(MAP_CACHE).then((c) => c.put(url, res.clone())).catch(() => {})
      return res
    }
  } catch {
    // fall through to the copy
  }
  const hit = await caches.match(url, { cacheName: MAP_CACHE })
  if (hit) return hit
  throw new Error('The map is not available offline yet. Download it from More, Offline, while you have signal.')
}

// The style, with English place names first (so it needs far fewer fonts offline) and, when offline, the
// tile source pinned to the version that was downloaded so cached tiles match.
export async function loadStyle(theme: MapLook, offline: boolean): Promise<StyleSpecification> {
  const style = (await (await cachedFetch(styleUrl(theme))).json()) as StyleSpecification & { sources: Record<string, { type: string; url?: string; tiles?: string[]; minzoom?: number; maxzoom?: number }> }
  const pack = readPack()
  if (offline && pack) {
    for (const src of Object.values(style.sources)) {
      if (src.type !== 'vector') continue
      delete src.url
      src.tiles = pack.tilejson.tiles
      src.minzoom = pack.tilejson.minzoom
      src.maxzoom = pack.tilejson.maxzoom
    }
  }
  for (const layer of style.layers) {
    if (layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout) {
      ;(layer.layout as Record<string, unknown>)['text-field'] = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]
    }
  }
  if (theme !== 'street') tint(style, theme)
  return style
}

export type MapKind = 'map' | 'street' | 'satellite'

const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'

// Satellite imagery with the vector map's labels on top, so names stay English and the labels cost nothing extra offline.
export async function loadSatellite(offline: boolean): Promise<StyleSpecification> {
  const base = await loadStyle('dark', offline)
  const labels = base.layers
    .filter((l) => l.type === 'symbol' && !/shield|one_way/.test(l.id))
    .map((l) => ({
      ...l,
      paint: { ...(l as { paint?: object }).paint, 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.85)', 'text-halo-width': 1.6, 'text-halo-blur': 0.5 },
    }))
  return {
    ...base,
    sources: {
      ...base.sources,
      imagery: { type: 'raster', tiles: [IMAGERY], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    },
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b0d11' } }, { id: 'imagery', type: 'raster', source: 'imagery' }, ...labels] as StyleSpecification['layers'],
  }
}
