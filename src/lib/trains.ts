import { routeSegments } from './segments'
import { arrAt, depAt } from './flights'
import type { Flight, Stop } from '../types'

// Typical journeys between common Japan destinations. Durations and lines change slowly, but always check
// the live timetable (the Google Maps link on each card) before travelling.
interface Hop {
  a: string
  b: string
  mins: [number, number]
  via: string
  note?: string
  // station names for the map link when the default (the city's main station) is not the right one
  aStation?: string
  bStation?: string
}

const HOPS: Hop[] = [
  { a: 'tokyo', b: 'kyoto', mins: [135, 150], via: 'Tokaido Shinkansen (Nozomi or Hikari)', note: 'Trains leave every 5 to 10 minutes. Oversized suitcases need a reserved seat with luggage space.' },
  { a: 'tokyo', b: 'osaka', mins: [150, 165], via: 'Tokaido Shinkansen to Shin-Osaka', note: 'Nozomi is fastest. Shin-Osaka is the Shinkansen station, one stop from Osaka Station on the JR line.', bStation: 'Shin-Osaka Station' },
  { a: 'kyoto', b: 'osaka', mins: [15, 30], via: 'JR Special Rapid to Osaka Station (about 30 min), or Shinkansen to Shin-Osaka (about 15 min)', note: 'The Hankyu line, Kawaramachi to Umeda (about 45 min), is the cheaper option.' },
  { a: 'tokyo', b: 'hakone', mins: [85, 95], via: 'Odakyu Romancecar, Shinjuku to Hakone-Yumoto', note: 'Romancecar seats are reserved. Or Shinkansen to Odawara (about 35 min) then a local train or bus. The Hakone Free Pass bundles the Odakyu ticket and local transport.', aStation: 'Shinjuku Station', bStation: 'Hakone-Yumoto Station' },
  { a: 'kyoto', b: 'nara', mins: [35, 50], via: 'JR Nara Line Miyakoji Rapid, or Kintetsu Limited Express' },
  { a: 'osaka', b: 'nara', mins: [35, 50], via: 'Kintetsu Nara Line from Osaka-Namba, or JR Yamatoji Rapid' },
  { a: 'osaka', b: 'kobe', mins: [25, 30], via: 'JR Special Rapid to Sannomiya' },
  { a: 'osaka', b: 'hiroshima', mins: [85, 100], via: 'Sanyo Shinkansen (Sakura or Nozomi)', aStation: 'Shin-Osaka Station' },
  { a: 'kyoto', b: 'hiroshima', mins: [105, 120], via: 'Shinkansen (Nozomi or Sakura)' },
  { a: 'tokyo', b: 'hiroshima', mins: [230, 250], via: 'Shinkansen (Nozomi or Mizuho)' },
  { a: 'tokyo', b: 'nagoya', mins: [95, 110], via: 'Tokaido Shinkansen' },
  { a: 'tokyo', b: 'kanazawa', mins: [150, 165], via: 'Hokuriku Shinkansen (Kagayaki)' },
  { a: 'tokyo', b: 'nikko', mins: [110, 130], via: 'Tobu Spacia from Asakusa', aStation: 'Asakusa Station', bStation: 'Tobu-Nikko Station' },
  { a: 'tokyo', b: 'kamakura', mins: [55, 65], via: 'JR Yokosuka Line' },
  { a: 'tokyo', b: 'yokohama', mins: [25, 35], via: 'JR Tokaido Line, Keikyu or Tokyu Toyoko' },
  { a: 'tokyo', b: 'kawaguchiko', mins: [100, 125], via: 'Fuji Excursion train or the highway bus from Shinjuku', aStation: 'Shinjuku Station', bStation: 'Kawaguchiko Station' },
  { a: 'tokyo', b: 'fukuoka', mins: [290, 320], via: 'Shinkansen, but flying (about 2 hours) is usually easier', bStation: 'Hakata Station' },
]

// Main station per city, for the map link.
const STATION: Record<string, string> = {
  tokyo: 'Tokyo Station',
  osaka: 'Osaka Station',
  kyoto: 'Kyoto Station',
  hakone: 'Hakone-Yumoto Station',
  nara: 'Nara Station',
  nikko: 'Tobu-Nikko Station',
  kamakura: 'Kamakura Station',
  yokohama: 'Yokohama Station',
  nagoya: 'Nagoya Station',
  hiroshima: 'Hiroshima Station',
  kanazawa: 'Kanazawa Station',
  fukuoka: 'Hakata Station',
  sapporo: 'Sapporo Station',
  kobe: 'Sannomiya Station',
  kawaguchiko: 'Kawaguchiko Station',
}

interface AirportLink {
  city: string
  mins: [number, number]
  via: string
  note?: string
}
const AIRPORTS: Record<string, { name: string; station: string; links: AirportLink[] }> = {
  NRT: {
    name: 'Narita Airport',
    station: 'Narita Airport Terminal 1',
    links: [{ city: 'tokyo', mins: [40, 90], via: 'Keisei Skyliner to Ueno (about 40 min), or Narita Express to Tokyo or Shinjuku (about 55 to 85 min)', note: 'Airport limousine buses also run to many hotels. Allow about 3 hours before an international departure.' }],
  },
  HND: {
    name: 'Haneda Airport',
    station: 'Haneda Airport Terminal 3',
    links: [{ city: 'tokyo', mins: [15, 35], via: 'Keikyu line to Shinagawa (about 15 min), or Tokyo Monorail to Hamamatsucho (about 20 min)', note: 'Allow about 3 hours before an international departure.' }],
  },
  KIX: {
    name: 'Kansai Airport',
    station: 'Kansai Airport Station',
    links: [
      { city: 'osaka', mins: [40, 70], via: 'Nankai Rapi:t to Namba (about 40 min), or JR Kansai Airport Rapid to Osaka Station (about 65 min)' },
      { city: 'kyoto', mins: [75, 90], via: 'JR Haruka limited express to Kyoto' },
    ],
  },
  NGO: { name: 'Chubu Centrair Airport', station: 'Chubu Centrair International Airport Station', links: [{ city: 'nagoya', mins: [30, 40], via: 'Meitetsu muSKY limited express to Nagoya' }] },
  FUK: { name: 'Fukuoka Airport', station: 'Fukuoka Airport Station', links: [{ city: 'fukuoka', mins: [5, 15], via: 'Subway to Hakata Station' }] },
  CTS: { name: 'New Chitose Airport', station: 'New Chitose Airport Station', links: [{ city: 'sapporo', mins: [35, 45], via: 'JR Rapid Airport to Sapporo' }] },
}

export interface Transfer {
  id: string
  kind: 'city' | 'airport-in' | 'airport-out'
  date: string
  from: string
  to: string
  mins?: [number, number]
  via?: string
  note?: string
  mapsFrom: string
  mapsTo: string
}

const key = (s: string) => s.trim().toLowerCase()
const station = (city: string) => STATION[key(city)] ?? `${city} Station`
const hopFor = (a: string, b: string) => HOPS.find((h) => (h.a === key(a) && h.b === key(b)) || (h.a === key(b) && h.b === key(a)))

// Opens Google Maps with live train times between two places.
export const transitUrl = (from: string, to: string) =>
  `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=transit`

export function findTransfers(days: string[], stopOn: (d: string) => Stop | undefined, flights: Flight[]): Transfer[] {
  const out: Transfer[] = []
  const segs = routeSegments(days, stopOn).filter((s) => s.city)

  for (let i = 1; i < segs.length; i++) {
    const [from, to] = [segs[i - 1].city, segs[i].city]
    if (key(from) === key(to)) continue
    const hop = hopFor(from, to)
    const forward = hop && hop.a === key(from)
    out.push({
      id: `city-${segs[i].start}-${key(from)}-${key(to)}`,
      kind: 'city',
      date: segs[i].start,
      from,
      to,
      mins: hop?.mins,
      via: hop?.via,
      note: hop?.note,
      mapsFrom: (forward ? hop?.aStation : hop?.bStation) ?? station(from),
      mapsTo: (forward ? hop?.bStation : hop?.aStation) ?? station(to),
    })
  }

  for (const f of flights) {
    const arrive = AIRPORTS[f.toIata ?? '']
    const arrDate = arrAt(f)?.slice(0, 10)
    if (arrive && arrDate) {
      const city = stopOn(arrDate)?.city
      const link = city ? arrive.links.find((l) => l.city === key(city)) : undefined
      if (city) {
        out.push({ id: `air-in-${f.id}`, kind: 'airport-in', date: arrDate, from: arrive.name, to: city, mins: link?.mins, via: link?.via, note: link?.note, mapsFrom: arrive.station, mapsTo: station(city) })
      }
    }
    const leave = AIRPORTS[f.fromIata ?? '']
    const depDate = depAt(f)?.slice(0, 10)
    if (leave && depDate) {
      const city = stopOn(depDate)?.city
      const link = city ? leave.links.find((l) => l.city === key(city)) : undefined
      if (city) {
        out.push({ id: `air-out-${f.id}`, kind: 'airport-out', date: depDate, from: city, to: leave.name, mins: link?.mins, via: link?.via, note: link?.note, mapsFrom: station(city), mapsTo: leave.station })
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export const fmtMins = (m: [number, number]) => {
  const f = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? ` ${String(n % 60).padStart(2, '0')}m` : ''}`)
  return m[0] === m[1] ? f(m[0]) : `${f(m[0])} to ${f(m[1])}`
}

export const TIPS: { title: string; text: string }[] = [
  { title: 'Get a Suica or Pasmo', text: 'An IC card works on trains, subways, buses and in many shops, across Tokyo, Kyoto, Osaka and most cities. On an iPhone you can add Suica to Apple Wallet (check your card is accepted for top-ups before you go).' },
  { title: 'Use Google Maps for times', text: 'It shows live train times, which platform, and the fare. Tap Depart at to plan for later. The Google Maps buttons on each card here open it already filled in.' },
  { title: 'Shinkansen tickets', text: 'Reserved seats cost a bit more than non-reserved cars. You can book on the day at the station, or in advance with the SmartEX app. A Japan Rail Pass rarely pays off for a simple Tokyo, Kyoto, Osaka trip since its 2023 price rise, so compare the single tickets first.' },
  { title: 'Big suitcases on the Shinkansen', text: 'On the Tokaido, Sanyo and Kyushu Shinkansen, bags with a combined length, width and height of 160 to 250 cm need a seat reservation in a car with an oversized baggage area. Smaller bags are fine anywhere.' },
  { title: 'Send luggage ahead', text: 'Takkyubin (luggage forwarding) can send a suitcase from one hotel to the next, usually arriving the next day, so you travel with a small bag. Ask the front desk. It is handy for a one-night side trip like Hakone.' },
  { title: 'Last trains', text: 'Most lines stop around midnight and restart around 5am. Check the last train before a late dinner, because a taxi back can be expensive.' },
  { title: 'Etiquette', text: 'Keep phone calls and loud talk off trains, put bags on the rack or between your feet, and queue at the marked spots on the platform.' },
]
