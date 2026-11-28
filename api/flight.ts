import { authenticate } from './_lib/auth.js'
import { isOn, plugin, withinMonthlyLimit } from './_lib/settings.js'
import { limited, tooMany } from './_lib/limit.js'
// Flight status lookup through AeroDataBox (RapidAPI). Free "Basic" plan: 400 API units a month, and this
// endpoint costs 2 units, so answers are cached at the edge and the app only re-checks when it matters.
const HOST = 'aerodatabox.p.rapidapi.com'

interface Movement {
  airport?: { iata?: string; fullName?: string; shortName?: string; municipalityName?: string; timeZone?: string }
  scheduledTime?: { utc?: string; local?: string }
  revisedTime?: { utc?: string; local?: string }
  predictedTime?: { utc?: string; local?: string }
  terminal?: string
  gate?: string
  baggageBelt?: string
}

interface Raw {
  number?: string
  status?: string
  departure?: Movement
  arrival?: Movement
  airline?: { name?: string; iata?: string }
  aircraft?: { model?: string }
}

// "2026-11-01 21:55+08:00" -> "2026-11-01T21:55"
const wall = (t?: { local?: string }) => t?.local?.match(/(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/)?.slice(1, 3).join('T')

export function normalize(raw: Raw, date: string) {
  const d = raw.departure ?? {}
  const a = raw.arrival ?? {}
  const dep = wall(d.scheduledTime)
  const arr = wall(a.scheduledTime)
  const depRev = wall(d.revisedTime) ?? wall(d.predictedTime)
  const arrRev = wall(a.revisedTime) ?? wall(a.predictedTime)
  return {
    number: (raw.number ?? '').replace(/\s+/g, '').toUpperCase(),
    date: dep?.slice(0, 10) ?? date,
    fromIata: d.airport?.iata,
    fromCity: d.airport?.municipalityName ?? d.airport?.shortName,
    fromTz: d.airport?.timeZone,
    toIata: a.airport?.iata,
    toCity: a.airport?.municipalityName ?? a.airport?.shortName,
    toTz: a.airport?.timeZone,
    depLocal: dep,
    arrLocal: arr,
    depRevised: depRev && depRev !== dep ? depRev : undefined,
    arrRevised: arrRev && arrRev !== arr ? arrRev : undefined,
    depTerminal: d.terminal,
    depGate: d.gate,
    arrTerminal: a.terminal,
    arrBaggage: a.baggageBelt,
    airline: raw.airline?.name,
    aircraft: raw.aircraft?.model,
    status: raw.status,
  }
}

export async function GET(request: Request) {
  // Only the app itself may call this, so nobody else can spend the quota.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response('Forbidden', { status: 403 })
  const who = await authenticate(request)
  if (who instanceof Response) return who
  if (limited('flight:' + who.uid, 60)) return tooMany()

  if (!(await isOn('flights'))) return Response.json({ error: 'not configured' }, { status: 501 })
  const key = (await plugin('flights')).apiKey
  if (!(await withinMonthlyLimit(who.uid, 'flights'))) return Response.json({ error: 'monthly limit', detail: 'You have used this month\'s share of this feature on this copy of Tabi.' }, { status: 429 })

  const params = new URL(request.url).searchParams
  const number = (params.get('number') ?? '').replace(/\s+/g, '').toUpperCase()
  const date = params.get('date') ?? ''
  if (!/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(number) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: 'bad request' }, { status: 400 })
  }

  const res = await fetch(`https://${HOST}/flights/number/${number}/${date}?dateLocalRole=Both`, {
    headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': HOST },
    signal: AbortSignal.timeout(10000),
  }).catch(() => null)

  if (!res) return Response.json({ error: 'unreachable' }, { status: 502 })
  if (res.status === 204 || res.status === 404) return Response.json({ error: 'not found' }, { status: 404 })
  if (res.status === 429) return Response.json({ error: 'quota reached' }, { status: 429 })
  if (!res.ok) return Response.json({ error: 'lookup failed', status: res.status }, { status: 502 })

  const flights = (await res.json().catch(() => [])) as Raw[]
  // an overnight flight can show up for both its departure and arrival date: prefer the one departing that day
  const match = flights.find((f) => wall(f.departure?.scheduledTime)?.startsWith(date)) ?? flights[0]
  if (!match) return Response.json({ error: 'not found' }, { status: 404 })

  return Response.json(
    { flight: normalize(match, date) },
    { headers: { 'cache-control': 'public, s-maxage=900, stale-while-revalidate=3600' } },
  )
}

export async function testFlights(): Promise<string> {
  const key = (await plugin('flights')).apiKey
  if (!key) throw new Error('Add a key first')
  const res = await fetch(`https://${HOST}/airports/iata/SYD`, { headers: { 'x-rapidapi-key': key, 'x-rapidapi-host': HOST }, signal: AbortSignal.timeout(10000) })
  if (res.status === 401 || res.status === 403) throw new Error('RapidAPI refused the key. Check it and that you subscribed to AeroDataBox.')
  if (!res.ok) throw new Error(`AeroDataBox answered ${res.status}`)
  return 'AeroDataBox accepted the key'
}
