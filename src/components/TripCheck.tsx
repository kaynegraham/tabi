import { useState } from 'react'
import { useTrip } from '../trip'
import { fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { trainsOn } from './TrainSheet'
import { flightsOn } from './FlightRow'

// A quick read of the plan for gaps: empty days, packed days, missing times and bookings without a reference.
export default function TripCheck() {
  const { days, ideas, trains, flights, staysOn } = useTrip()
  const [open, setOpen] = useState(false)
  const notes: string[] = []

  for (const d of days) {
    const n = itemsOn(ideas, d).length
    const travelling = trainsOn(trains, d).length > 0 || flightsOn(flights, d).length > 0
    if (n === 0 && !travelling) notes.push(`${fmtDay(d)} has nothing planned`)
    else if (n > 6) notes.push(`${fmtDay(d)} has ${n} stops, which is a lot`)
  }
  const noHotel = days.filter((d) => staysOn(d).length === 0)
  if (noHotel.length > 0) notes.push(`${noHotel.length} ${noHotel.length === 1 ? 'night has' : 'nights have'} no hotel saved`)
  for (const t of trains) {
    if (!t.ref) notes.push(`${t.from} to ${t.to} on ${fmtDay(t.date)} has no reservation number`)
    if (!t.time) notes.push(`${t.from} to ${t.to} on ${fmtDay(t.date)} has no departure time`)
  }
  const unscheduled = ideas.filter((i) => !i.scheduledDay && i.priority === 'must').length
  if (unscheduled > 0) notes.push(`${unscheduled} must-do ${unscheduled === 1 ? 'idea is' : 'ideas are'} not on a day yet`)
  const untimed = ideas.filter((i) => i.scheduledDay && !i.scheduledTime && i.priority === 'must').length
  if (untimed > 0) notes.push(`${untimed} scheduled must-do ${untimed === 1 ? 'has' : 'have'} no time`)

  if (notes.length === 0) return <p className="mb-4 text-sm text-muted">✅ Trip check: nothing missing.</p>
  return (
    <div className="mb-4">
      <button className="chip" onClick={() => setOpen((v) => !v)}>
        🔎 Trip check: {notes.length} {notes.length === 1 ? 'thing' : 'things'} to look at
      </button>
      {open && (
        <ul className="card mt-2 list-disc space-y-1 p-4 pl-8 text-sm text-muted">
          {notes.slice(0, 20).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
