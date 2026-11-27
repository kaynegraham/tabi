import { authenticate } from './_lib/auth.js'
import { limited, tooMany } from './_lib/limit.js'
import { isOn } from './_lib/settings.js'
import { isWikiKind, shape, wikiUrl } from './_lib/discover-core.js'

// Well-known places near a city. Done here, not in each phone's browser, so Wikipedia sees one polite,
// identified client, 429s can be retried, and each city is looked up once a week for everyone (edge cache).
const UA = 'Tabi/1.0 (https://github.com/kaynegraham/tabi; trip planner) discover'

async function getJson(url: URL | string, signal: AbortSignal) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { 'user-agent': UA, 'api-user-agent': UA, accept: 'application/json' }, signal })
    if (res.status === 429 || res.status === 503) {
      const wait = Math.min(Number(res.headers.get('retry-after')) || 1, 4) * 1000
      await new Promise((r) => setTimeout(r, wait))
      continue
    }
    if (!res.ok) throw new Error(`upstream ${res.status}`)
    return res.json()
  }
  throw new Error('upstream busy')
}

export async function GET(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response('Forbidden', { status: 403 })
  const who = await authenticate(request)
  if (who instanceof Response) return who
  if (limited('discover:' + who.uid, 200)) return tooMany()
  if (!(await isOn('discover'))) return Response.json({ error: 'not configured' }, { status: 501 })

  const params = new URL(request.url).searchParams
  const city = (params.get('city') ?? '').trim()
  const kind = params.get('kind') ?? 'highlights'
  const category = params.get('category') ?? 'sight'
  if (!city || city.length > 80 || !isWikiKind(kind)) return Response.json({ error: 'bad request' }, { status: 400 })

  try {
    const signal = AbortSignal.timeout(15000)
    const geo = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en`, signal)) as {
      results?: { latitude: number; longitude: number }[]
    }
    const at = geo.results?.[0]
    if (!at) return Response.json({ items: [] }, { headers: { 'cache-control': 'public, s-maxage=86400' } })

    const items = shape(await getJson(wikiUrl(at.latitude, at.longitude, kind), signal), city, category as never)
    return Response.json(
      { items },
      // an empty answer is cached briefly so a transient failure does not stick for a week
      { headers: { 'cache-control': items.length ? 'public, s-maxage=604800, stale-while-revalidate=2592000' : 'public, s-maxage=600' } },
    )
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 })
  }
}
