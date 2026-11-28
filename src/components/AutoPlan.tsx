import { useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { planDays } from '../lib/autoplan'
import { fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { placeIdeas } from '../lib/db'
import { toast } from '../lib/toast'
import IdeaThumb from './IdeaThumb'
import Sheet from './Sheet'

export default function AutoPlan({ onClose }: { onClose: () => void }) {
  const { trip, ideas, days, cityOn } = useTrip()
  const [perDay, setPerDay] = useState(3)
  const plan = useMemo(() => planDays(days, ideas, cityOn, perDay), [days, ideas, cityOn, perDay])
  const total = [...plan.values()].reduce((n, l) => n + l.length, 0)

  const apply = () => {
    for (const [day, list] of plan) placeIdeas(trip.id, day, [...itemsOn(ideas, day).map((i) => i.id), ...list.map((i) => i.id)])
    toast(`Placed ${total} ideas into ${plan.size} days`)
    onClose()
  }

  return (
    <Sheet title="Auto-fill days" onClose={onClose}>
      <p className="mb-4 text-sm text-muted">
        Fills days that have room with ideas from that day's city. Must-dos go first, and nearby places are grouped together. Nothing is saved until you apply.
      </p>
      <div className="mb-5 flex items-center gap-2">
        <span className="label mb-0 mr-2">Per day</span>
        {[2, 3, 4].map((n) => (
          <button key={n} className="chip" data-on={perDay === n} onClick={() => setPerDay(n)}>
            {n}
          </button>
        ))}
      </div>

      {plan.size === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">
          Nothing to place. Either every day is full, or there are no unscheduled ideas in the cities you will be in.
        </p>
      ) : (
        <div className="mb-5 flex flex-col gap-3">
          {[...plan].map(([day, list]) => (
            <div key={day} className="rounded-2xl border border-line bg-surface2 p-3">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-semibold">{fmtDay(day)}</span>
                <span className="text-xs text-muted">{cityOn(day)}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {list.map((i) => (
                  <div key={i.id} className="flex items-center gap-2.5 text-sm">
                    <IdeaThumb idea={i} size={28} />
                    <span className="truncate">{i.title}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <button className="btn btn-primary min-h-13 w-full text-base" disabled={plan.size === 0} onClick={apply}>
        Place {total} ideas
      </button>
    </Sheet>
  )
}
