import { cached, remember } from '../../lib/geo'

export interface JapaneseText {
  name?: string
  address?: string
  postcode?: string
}

const JA = /[　-ヿ㐀-鿿＀-￯]/
const RUN = /[　-ヿ㐀-鿿＀-￯][　-ヿ㐀-鿿＀-￯ー・ ]*/g

// Map names are often a jumble of scripts ("Храм Сенсодзи 金龍山 浅草寺"); keep just the Japanese.
const onlyJapanese = (s = '') => (s.match(RUN) ?? []).map((x) => x.trim()).join(' ').trim()

type Props = Record<string, string | undefined>

function address(p: Props) {
  const parts: string[] = []
  for (const x of [p.state, p.city ?? p.county, p.district, p.locality, p.street]) {
    const v = onlyJapanese(x)
    if (v && parts[parts.length - 1] !== v && !parts.includes(v)) parts.push(v)
  }
  const line = parts.join('')
  const number = p.housenumber?.trim()
  return {
    postcode: p.postcode ? `〒${p.postcode}` : undefined,
    address: line ? `${line}${number ? number.replace(/\s+/g, '-') : ''}` : undefined,
  }
}

async function json(url: URL, signal?: AbortSignal) {
  const res = await fetch(url, { signal })
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(res.status === 429 ? 'busy' : `status ${res.status}`)
  return (await res.json()) as { features?: { properties: Props; geometry: { coordinates: [number, number] } }[] }
}

// Japanese name and address for a place, to show a taxi driver. Photon returns local-language text when no
// language is asked for, so searching near the pin finds the place itself, and a reverse lookup fills gaps.
export async function japaneseFor(name: string, lat: number, lon: number, signal?: AbortSignal): Promise<JapaneseText> {
  const key = `tabi:ja:${name.toLowerCase()}|${lat.toFixed(4)},${lon.toFixed(4)}`
  const hit = cached<JapaneseText>(key)
  if (hit) return hit

  const out: JapaneseText = {}
  const near = (c: [number, number]) => Math.hypot((c[1] - lat) * 111, (c[0] - lon) * 91)

  try {
    const u = new URL('https://photon.komoot.io/api/')
    u.searchParams.set('q', name)
    u.searchParams.set('limit', '6')
    u.searchParams.set('lat', String(lat))
    u.searchParams.set('lon', String(lon))
    u.searchParams.set('bbox', [lon - 0.015, lat - 0.015, lon + 0.015, lat + 0.015].join(','))
    const found = ((await json(u, signal)).features ?? []).filter((f) => JA.test(f.properties.name ?? '')).sort((a, b) => near(a.geometry.coordinates) - near(b.geometry.coordinates))[0]
    if (found && near(found.geometry.coordinates) < 0.5) {
      out.name = onlyJapanese(found.properties.name)
      Object.assign(out, address(found.properties))
    }
  } catch {
    // fall through to the reverse lookup
  }

  if (!out.address) {
    try {
      const r = new URL('https://photon.komoot.io/reverse')
      r.searchParams.set('lat', String(lat))
      r.searchParams.set('lon', String(lon))
      const f = (await json(r, signal)).features?.[0]
      if (f) Object.assign(out, address(f.properties))
    } catch {
      // offline or busy
    }
  }

  if (out.name || out.address) remember(key, out)
  return out
}
