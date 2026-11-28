import { useTrip } from '../trip'
import { distanceKm } from '../lib/geo'
import { itemsOn, nextOrder } from '../lib/schedule'
import { scheduleIdea } from '../lib/db'
import { category } from '../lib/constants'
import { toast } from '../lib/toast'
import type { Idea } from '../types'

const has = (i: Idea) => i.lat !== undefined && i.lon !== undefined

// Smaller unscheduled ideas (a snack, a shop) that are close to what is already planned that day, one tap to add.
export default function NearbySmall({ day }: { day: string }) {
  const { trip, ideas } = useTrip()
  const planned = itemsOn(ideas, day).filter(has)
  if (planned.length === 0) return null
  const near = ideas
    .filter((i) => !i.scheduledDay && has(i) && i.priority !== 'must')
    .map((i) => {
      const anchor = planned.map((p) => ({ p, km: distanceKm({ lat: p.lat!, lon: p.lon! }, { lat: i.lat!, lon: i.lon! }) })).sort((a, b) => a.km - b.km)[0]
      return { i, ...anchor }
    })
    .filter((x) => x.km < 1.5)
    .sort((a, b) => a.km - b.km)
    .slice(0, 4)
  if (near.length === 0) return null
  return (
    <div className="mt-3 rounded-2xl border border-dashed border-line p-3">
      <div className="mb-2 text-xs font-semibold text-muted">Small stops nearby you could add</div>
      <div className="flex flex-col gap-1.5">
        {near.map(({ i, p, km }) => (
          <button
            key={i.id}
            className="flex items-center gap-2 rounded-xl bg-surface2 px-3 py-2 text-left text-sm active:bg-surface3"
            onClick={() => {
              scheduleIdea(trip.id, i.id, day, nextOrder(ideas, day))
              toast(`Added ${i.title} to the day`)
            }}
          >
            <span>{category(i.category).icon}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{i.title}</span>
            <span className="shrink-0 text-xs text-muted">{km < 0.1 ? 'next door' : `${Math.round(km * 1000)} m`} from {p.title}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
