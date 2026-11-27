import { cached, remember } from './geo'
import type { Discovery } from './discover'

export interface PlaceInfo {
  title: string
  extract: string
  url: string
  // average English Wikipedia views per month over the last few months: a rough measure of how much attention a place gets
  views: number
}

export type Tier = { label: string; level: 0 | 1 | 2 | 3 | 4; advice: string }

export function tierOf(views: number | undefined): Tier | null {
  if (views === undefined) return null
  if (views >= 100_000) return { label: 'Extremely popular', level: 4, advice: 'Expect crowds and queues. Go right at opening or on a weekday, and book ahead if you can.' }
  if (views >= 30_000) return { label: 'Very popular', level: 3, advice: 'A headline sight, so it gets busy. Mornings and weekdays are calmer.' }
  if (views >= 8_000) return { label: 'Popular', level: 2, advice: 'Well known but usually manageable. Peak weekends can be busy.' }
  if (views >= 2_000) return { label: 'Known', level: 1, advice: 'Not a big tourist draw, so it should be fairly relaxed.' }
  return { label: 'Hidden gem', level: 0, advice: 'Few people write or read about it, so it is likely to be quiet.' }
}

const api = 'https://en.wikipedia.org/w/api.php'

async function json<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`answered ${res.status}`)
  return (await res.json()) as T
}

const ymd = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}0100`

export async function monthlyViews(title: string, signal?: AbortSignal): Promise<number | undefined> {
  const key = `tabi:views:${title}`
  const hit = cached<{ t: number; v: number | null }>(key)
  if (hit && Date.now() - hit.t < 14 * 864e5) return hit.v ?? undefined
  const end = new Date()
  end.setUTCDate(1)
  const start = new Date(end)
  start.setUTCMonth(start.getUTCMonth() - 3)
  try {
    const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title.replace(/ /g, '_'))}/monthly/${ymd(start)}/${ymd(end)}`
    const data = await json<{ items?: { views: number }[] }>(url, signal)
    const items = data.items ?? []
    const v = items.length ? Math.round(items.reduce((s, i) => s + i.views, 0) / items.length) : undefined
    remember(key, { t: Date.now(), v: v ?? null })
    return v
  } catch (e) {
    if (signal?.aborted) throw e
    // a place with no article of its own has no views; remember that too so we do not keep asking
    remember(key, { t: Date.now(), v: null })
    return undefined
  }
}

interface Page {
  title: string
  extract?: string
  fullurl?: string
}

// The Wikipedia article behind a suggestion: by page id when it came from Wikipedia, otherwise the closest article to its pin.
async function articleFor(d: Discovery, signal?: AbortSignal): Promise<Page | null> {
  const base = `${api}?action=query&format=json&origin=*&prop=extracts|info&exintro=1&explaintext=1&exsentences=5&inprop=url`
  if (/^\d+$/.test(d.key)) {
    const data = await json<{ query?: { pages?: Record<string, Page> } }>(`${base}&pageids=${d.key}`, signal)
    return Object.values(data.query?.pages ?? {})[0] ?? null
  }
  const near = await json<{ query?: { geosearch?: { title: string }[] } }>(`${api}?action=query&format=json&origin=*&list=geosearch&gscoord=${d.lat}|${d.lon}&gsradius=300&gslimit=8`, signal)
  const words = d.name.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
  const match = near.query?.geosearch?.find((g) => words.some((w) => g.title.toLowerCase().includes(w)))
  if (!match) return null
  const data = await json<{ query?: { pages?: Record<string, Page> } }>(`${base}&titles=${encodeURIComponent(match.title)}`, signal)
  return Object.values(data.query?.pages ?? {})[0] ?? null
}

export async function placeInfo(d: Discovery, signal?: AbortSignal): Promise<PlaceInfo | null> {
  const key = `tabi:pinfo:${d.key}`
  const hit = cached<{ t: number; info: PlaceInfo | null }>(key)
  if (hit && Date.now() - hit.t < 14 * 864e5) return hit.info
  const page = await articleFor(d, signal)
  if (!page) {
    remember(key, { t: Date.now(), info: null })
    return null
  }
  const info: PlaceInfo = {
    title: page.title,
    extract: page.extract ?? '',
    url: page.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    views: (await monthlyViews(page.title, signal)) ?? 0,
  }
  remember(key, { t: Date.now(), info })
  return info
}

// Views for the whole list, a few at a time, calling back as each arrives.
export async function popularityFor(items: Discovery[], onViews: (key: string, views: number) => void, signal: AbortSignal) {
  const queue = items.filter((d) => /^\d+$/.test(d.key)).slice(0, 40)
  const pageTitle = async (d: Discovery) => {
    const hit = cached<{ t: number; info: PlaceInfo | null }>(`tabi:pinfo:${d.key}`)
    if (hit?.info) return hit.info.title
    return d.name
  }
  const worker = async () => {
    for (let d = queue.shift(); d && !signal.aborted; d = queue.shift()) {
      try {
        const v = await monthlyViews(await pageTitle(d), signal)
        if (v !== undefined) onViews(d.key, v)
      } catch {
        return
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
}
