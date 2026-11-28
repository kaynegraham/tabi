import { useEffect, useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { fmtDistance, type Coords } from '../lib/geo'
import { legsKm, optimizeDay } from '../lib/optimize'
import { findStay } from '../lib/places'
import { reorderIdeas } from '../lib/db'
import { dayRouteUrl, point, type TravelMode } from '../lib/route'
import { fmtDay } from '../lib/dates'
import { toast } from '../lib/toast'
import Icon from './Icon'
import Sheet from './Sheet'
import type { Idea } from '../types'

const modes: { key: TravelMode; label: string }[] = [
  { key: 'transit', label: 'Train' },
  { key: 'walking', label: 'Walk' },
  { key: 'driving', label: 'Drive' },
]

const dirUrl = (from: string, to: string, mode: TravelMode) =>
  `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=${mode}`

export default function OptimizeSheet({ day, items, onClose }: { day: string; items: Idea[]; onClose: () => void }) {
  const { trip, stopOn, staysOn } = useTrip()
  const stay = staysOn(day)[0]
  const [hotel, setHotel] = useState<Coords | null>(null)
  const [mode, setMode] = useState<TravelMode>('transit')

  useEffect(() => {
    if (!stay?.accommodation) return
    let alive = true
    findStay(stay.accommodation, stay.address, stay.city).then((c) => alive && setHotel(c))
    return () => {
      alive = false
    }
  }, [stay?.accommodation, stay?.address, stay?.city])

  const start = hotel ?? undefined
  const plan = useMemo(() => optimizeDay(items, start), [items, start])
  const saved = plan.before - plan.after
  const changed = plan.order.some((i, n) => i.id !== items[n]?.id)
  const legs = legsKm(plan.order, start)
  const placed = plan.order.filter((i) => i.lat !== undefined && i.lon !== undefined)

  const apply = () => {
    reorderIdeas(trip.id, plan.order.map((i) => i.id))
    toast('Day reordered')
    onClose()
  }

  return (
    <Sheet title={`Best order for ${fmtDay(day)}`} onClose={onClose}>
      {placed.length < 2 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
          At least two stops need a location to work out an order. Open a stop and use the place search, or add it from Discover, so it has a pin.
        </p>
      ) : (
        <>
          <div className="mb-4 rounded-2xl bg-surface2 p-4">
            {changed && saved > 0.2 ? (
              <>
                <div className="display text-2xl font-semibold">
                  Saves about {fmtDistance(saved)} <span className="text-base font-medium text-muted">({Math.round((saved / plan.before) * 100)}% less)</span>
                </div>
                <p className="text-sm text-muted">
                  Straight-line distance {fmtDistance(plan.before)} now, {fmtDistance(plan.after)} in the new order{start ? ', starting from your hotel' : ''}.
                </p>
              </>
            ) : (
              <>
                <div className="display text-2xl font-semibold">Already a good order</div>
                <p className="text-sm text-muted">About {fmtDistance(plan.after)} in total{start ? ' from your hotel' : ''}. Nothing to gain by moving things.</p>
              </>
            )}
          </div>

          <Schematic before={items} after={plan.order} hotel={start} />

          <ol className="my-4 flex flex-col gap-2">
            {hotel && stay && (
              <li className="flex items-center gap-3 text-sm text-muted">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface3">
                  <Icon name="bed" className="h-4 w-4" />
                </span>
                {stay.accommodation}
              </li>
            )}
            {plan.order.map((i) => {
              const k = placed.indexOf(i)
              const prev = k > 0 ? placed[k - 1] : null
              return (
                <li key={i.id} className="flex items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-fg">{plan.order.indexOf(i) + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {i.title}
                      {i.scheduledTime && <span className="ml-2 text-xs font-medium text-muted">{i.scheduledTime}</span>}
                    </span>
                    <span className="block text-xs text-muted">{k < 0 ? 'No location yet' : k === 0 && !start ? 'Start' : `${fmtDistance(legs[k])} from ${prev ? prev.title : 'the hotel'}`}</span>
                  </span>
                  {k > 0 && prev && (
                    <a className="btn btn-sm shrink-0" href={dirUrl(point(prev), point(i), mode)} target="_blank" rel="noreferrer" aria-label={`Directions from ${prev.title} to ${i.title}`}>
                      <Icon name="route" className="h-4 w-4" />
                    </a>
                  )}
                </li>
              )
            })}
          </ol>

          {plan.anchored > 0 && <p className="mb-2 text-xs text-muted">{plan.anchored} stop{plan.anchored === 1 ? ' has' : 's have'} a set time and stay in time order; the rest are fitted around them.</p>}
          {plan.unplaced.length > 0 && <p className="mb-2 text-xs text-keen">{plan.unplaced.map((u) => u.title).join(', ')} {plan.unplaced.length === 1 ? 'has' : 'have'} no location yet, so {plan.unplaced.length === 1 ? 'it is' : 'they are'} left at the end.</p>}
          {stay?.accommodation && !hotel && <p className="mb-2 text-xs text-muted">Could not find the hotel on the map, so the day is ordered without a start point.</p>}

          <div className="mt-4 mb-3 flex items-center gap-2">
            <span className="label mb-0">Directions by</span>
            {modes.map((m) => (
              <button key={m.key} className="chip" data-on={mode === m.key} onClick={() => setMode(m.key)}>
                {m.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <a className="btn min-h-12" href={dayRouteUrl(plan.order, stay ? stopOn(day) : undefined, mode) ?? '#'} target="_blank" rel="noreferrer">
              <Icon name="route" className="h-4 w-4" /> Open in Google Maps
            </a>
            <button className="btn btn-primary min-h-12" disabled={!changed} onClick={apply}>
              {changed ? 'Use this order' : 'Order is best'}
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">Distances are straight-line, so they show how spread out the day is. Google Maps has the real travel times.</p>
        </>
      )}
    </Sheet>
  )
}

// A tiny map-free picture of the route: dashed is the current order, solid is the new one.
function Schematic({ before, after, hotel }: { before: Idea[]; after: Idea[]; hotel?: Coords }) {
  const pts = after.filter((i) => i.lat !== undefined && i.lon !== undefined)
  const all: Coords[] = [...pts.map((p) => ({ lat: p.lat!, lon: p.lon! })), ...(hotel ? [hotel] : [])]
  if (all.length < 2) return null
  const minLat = Math.min(...all.map((p) => p.lat))
  const maxLat = Math.max(...all.map((p) => p.lat))
  const minLon = Math.min(...all.map((p) => p.lon))
  const maxLon = Math.max(...all.map((p) => p.lon))
  const W = 320
  const H = 190
  const pad = 22
  const cosLat = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const spanX = Math.max((maxLon - minLon) * cosLat, 1e-4)
  const spanY = Math.max(maxLat - minLat, 1e-4)
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY)
  const offX = (W - spanX * scale) / 2
  const offY = (H - spanY * scale) / 2
  const xy = (c: Coords) => [offX + (c.lon - minLon) * cosLat * scale, H - offY - (c.lat - minLat) * scale] as const
  const line = (list: Coords[]) => list.map((c) => xy(c).join(',')).join(' ')
  const cur = before.filter((i) => i.lat !== undefined && i.lon !== undefined).map((i) => ({ lat: i.lat!, lon: i.lon! }))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl border border-line bg-surface2" role="img" aria-label="Route sketch">
      <polyline points={line(hotel ? [hotel, ...cur] : cur)} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
      <polyline points={line(hotel ? [hotel, ...pts.map((p) => ({ lat: p.lat!, lon: p.lon! }))] : pts.map((p) => ({ lat: p.lat!, lon: p.lon! })))} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {hotel && (() => {
        const [x, y] = xy(hotel)
        return <rect x={x - 6} y={y - 6} width="12" height="12" rx="3" fill="var(--fg)" />
      })()}
      {pts.map((p, n) => {
        const [x, y] = xy({ lat: p.lat!, lon: p.lon! })
        return (
          <g key={p.id}>
            <circle cx={x} cy={y} r="10" fill="var(--accent)" />
            <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
              {n + 1}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

