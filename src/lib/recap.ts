import { distanceKm } from './geo'
import { homeOf as homeIn, kind, localOf as localIn, type Pair } from './money'
import type { Entry, Expense, Idea, Photo } from '../types'

const top = <T,>(items: T[], key: (t: T) => string) => {
  const counts = new Map<string, number>()
  for (const i of items) counts.set(key(i), (counts.get(key(i)) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])[0] as [string, number] | undefined
}

export interface Recap {
  daysSoFar: number
  cities: string[]
  placesDone: number
  placesPlanned: number
  hopKm: number
  busiest?: { day: string; n: number }
  spendHome: number
  spendLocal: number
  perDayHome: number
  priciest?: { title: string; fmtHome: number }
  topSpend?: { label: string; icon: string; fmtHome: number }
  photos: number
  topPhotoCategory?: [string, number]
  photosBy: [string, number][]
  firstPhoto?: Photo
  entries: number
  topMood?: [string, number]
  words: number
}

export function recap(opts: { days: string[]; today: string; ideas: Idea[]; expenses: Expense[]; photos: Photo[]; entries: Entry[]; cityOn: (d: string) => string; pair: Pair }): Recap {
  const { days, today, ideas, expenses, photos, entries, cityOn, pair } = opts
  const homeOf = (e: Expense) => homeIn(e, pair)
  const localOf = (e: Expense) => localIn(e, pair)
  const past = days.filter((d) => d <= today)
  const done = ideas.filter((i) => i.done)

  let hopKm = 0
  const perDay = new Map<string, number>()
  for (const d of past) {
    const stops = ideas.filter((i) => i.scheduledDay === d && i.lat !== undefined && i.lon !== undefined).sort((a, b) => a.order - b.order)
    for (let n = 1; n < stops.length; n++) hopKm += distanceKm({ lat: stops[n - 1].lat!, lon: stops[n - 1].lon! }, { lat: stops[n].lat!, lon: stops[n].lon! })
    perDay.set(d, done.filter((i) => i.scheduledDay === d).length)
  }
  const busiest = [...perDay].sort((a, b) => b[1] - a[1])[0]

  const spendHome = expenses.reduce((n, e) => n + homeOf(e), 0)
  const priciest = [...expenses].sort((a, b) => homeOf(b) - homeOf(a))[0]
  const kinds = new Map<string, number>()
  expenses.forEach((e) => kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + homeOf(e)))
  const topKind = [...kinds].sort((a, b) => b[1] - a[1])[0]

  return {
    daysSoFar: past.length,
    cities: [...new Set(past.map(cityOn).filter(Boolean))],
    placesDone: done.length,
    placesPlanned: ideas.filter((i) => i.scheduledDay).length,
    hopKm,
    busiest: busiest && busiest[1] > 0 ? { day: busiest[0], n: busiest[1] } : undefined,
    spendHome,
    spendLocal: expenses.reduce((n, e) => n + localOf(e), 0),
    perDayHome: past.length ? spendHome / past.length : 0,
    priciest: priciest ? { title: priciest.title, fmtHome: homeOf(priciest) } : undefined,
    topSpend: topKind ? { label: kind(topKind[0] as never).label, icon: kind(topKind[0] as never).icon, fmtHome: topKind[1] } : undefined,
    photos: photos.length,
    topPhotoCategory: top(photos, (p) => p.category),
    photosBy: [...new Map(photos.map((p) => [p.uploaderName, 0])).keys()].map((n) => [n, photos.filter((p) => p.uploaderName === n).length] as [string, number]).sort((a, b) => b[1] - a[1]),
    firstPhoto: photos.filter((p) => !p.undated && p.day >= days[0] && p.day <= days[days.length - 1]).sort((a, b) => a.takenAt - b.takenAt)[0],
    entries: entries.length,
    topMood: top(entries, (e) => e.mood),
    words: entries.reduce((n, e) => n + (e.text.trim() ? e.text.trim().split(/\s+/).length : 0), 0),
  }
}
