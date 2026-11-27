import { useTrip } from '../trip'
import { diffDays, fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import Sheet from './Sheet'

export default function DayPicker({
  title,
  city,
  current,
  onPick,
  onClose,
}: {
  title: string
  city: string
  current?: string | null
  onPick: (day: string) => void
  onClose: () => void
}) {
  const { trip, days, cityOn, ideas, today } = useTrip()
  const matching = days.filter((d) => cityOn(d).toLowerCase() === city.toLowerCase())
  const rest = days.filter((d) => !matching.includes(d))

  const row = (d: string) => {
    const n = itemsOn(ideas, d).length
    return (
      <button
        key={d}
        disabled={d === current}
        className="btn min-h-14 w-full justify-start gap-4 text-left disabled:opacity-40"
        onClick={() => {
          onPick(d)
          onClose()
        }}
      >
        <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl bg-surface3 text-xs leading-none font-bold">
          <span className="text-[9px] text-muted">DAY</span>
          {diffDays(trip.startDate, d) + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">
            {fmtDay(d)}
            {d === today && <span className="ml-2 text-xs font-semibold text-accent">TODAY</span>}
          </span>
          <span className="block truncate text-xs font-normal text-muted">
            {cityOn(d) || 'No stop'} · {n} planned
          </span>
        </span>
      </button>
    )
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-2">
        {matching.length > 0 && (
          <>
            <div className="label">{city} days</div>
            {matching.map(row)}
            <div className="label mt-3">Other days</div>
          </>
        )}
        {rest.map(row)}
      </div>
    </Sheet>
  )
}
