import { useState } from 'react'
import { useTrip } from '../trip'
import { addDays, diffDays } from '../lib/dates'
import { updateTrip } from '../lib/db'
import { countryCode } from '../destinations'
import { COUNTRIES, country, flag } from '../destinations/countries'
import DateField from './DateField'
import Sheet from './Sheet'
import { checkTripDates, clean, isBlank, LIMITS, longTripNote, tripDateBounds } from '../lib/validate'

export default function EditTripSheet({ onClose }: { onClose: () => void }) {
  const { trip, ideas, stops } = useTrip()
  const [name, setName] = useState(trip.name)
  const [start, setStart] = useState(trip.startDate)
  const [end, setEnd] = useState(trip.endDate)
  const [timezone, setTimezone] = useState(trip.timezone)
  const [dest, setDest] = useState(countryCode(trip) ?? '')
  const pickDest = (code: string) => {
    setDest(code)
    const c = country(code)
    if (c?.zones[0] && !c.zones.includes(timezone)) setTimezone(c.zones[0])
  }
  const [move, setMove] = useState(true)
  const zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [trip.timezone]

  const oldLength = diffDays(trip.startDate, trip.endDate) + 1
  const length = diffDays(start, end) + 1
  const shift = diffDays(trip.startDate, start)
  const outside = ideas.filter((i) => i.scheduledDay && (i.scheduledDay < start || i.scheduledDay > end)).length
  const outsideAfterMove = move
    ? ideas.filter((i) => i.scheduledDay && (addDays(i.scheduledDay, shift) < start || addDays(i.scheduledDay, shift) > end)).length
    : outside
  const changedDates = start !== trip.startDate || end !== trip.endDate
  // an old trip can still be renamed; the dates are only checked once they change
  const problem = isBlank(name) ? 'Give the trip a name.' : changedDates ? checkTripDates(start, end) : ''
  const bounds = tripDateBounds()

  const pickStart = (v: string) => {
    // keep the trip the same length when the start moves, which is almost always what is wanted
    if (end >= start) setEnd(addDays(v, diffDays(start, end)))
    else setEnd(v)
    setStart(v)
  }

  const save = () => {
    if (problem) return
    const changedDest = dest !== (countryCode(trip) ?? '')
    const patch = {
      name: clean(name, LIMITS.tripName),
      startDate: start,
      endDate: end,
      timezone,
      ...(changedDest && dest ? { country: dest, currency: country(dest)?.currency ?? trip.currency } : {}),
    }
    updateTrip(trip.id, patch, move && shift !== 0 ? { days: shift, ideas, stops } : undefined)
    onClose()
  }

  return (
    <Sheet title="Trip details" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div>
          <label className="label" htmlFor="edit-name">
            Name
          </label>
          <input id="edit-name" className="input" maxLength={LIMITS.tripName} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <DateField label="Starts" value={start} min={changedDates ? bounds.min : undefined} max={bounds.max} onChange={pickStart} />
        <DateField label="Ends" value={end} min={start} max={bounds.max} onChange={setEnd} />
        <p className="-mt-2 text-sm text-muted">
          {length} {length === 1 ? 'day' : 'days'}
          {length !== oldLength ? ` (was ${oldLength})` : ''}
        </p>
        {changedDates && longTripNote(start, end) && <p className="-mt-2 text-sm text-muted">{longTripNote(start, end)}</p>}

        {changedDates && shift !== 0 && (ideas.some((i) => i.scheduledDay) || stops.length > 0) && (
          <label className="flex items-start gap-3 rounded-2xl border border-line p-3.5 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--accent)]" checked={move} onChange={(e) => setMove(e.target.checked)} />
            <span>
              Move the plan with the new start date
              <span className="block text-muted">
                Planned days and stays shift {Math.abs(shift)} {Math.abs(shift) === 1 ? 'day' : 'days'} {shift > 0 ? 'later' : 'earlier'}. Flights keep their own dates.
              </span>
            </span>
          </label>
        )}
        {outsideAfterMove > 0 && changedDates && (
          <p className="rounded-2xl border border-line bg-surface2 p-3.5 text-sm text-muted">
            {outsideAfterMove} planned {outsideAfterMove === 1 ? 'idea falls' : 'ideas fall'} outside the new dates. They stay saved but will not show on a day until you move them.
          </p>
        )}

        <div>
          <label className="label" htmlFor="edit-dest">
            Destination
          </label>
          <select id="edit-dest" className="input" value={dest} onChange={(e) => pickDest(e.target.value)}>
            <option value="">Somewhere else, or several countries</option>
            {[...COUNTRIES]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((c) => (
                <option key={c.code} value={c.code}>
                  {flag(c.code)} {c.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="label" htmlFor="edit-tz">
            Timezone
          </label>
          <select id="edit-tz" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {!zones.includes(timezone) && <option>{timezone}</option>}
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        {problem && <p className="text-sm text-accent">{problem}</p>}
        <button className="btn btn-primary min-h-12" onClick={save} disabled={Boolean(problem)}>
          Save
        </button>
      </div>
    </Sheet>
  )
}
