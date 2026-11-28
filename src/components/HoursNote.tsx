import { useEffect, useState } from 'react'
import { hoursFor, openAt, type Hours } from '../lib/hours'
import type { Idea } from '../types'

// A small line under a planned stop: its opening hours that day, with a warning when the plan lands on a closed time.
export default function HoursNote({ idea }: { idea: Idea }) {
  const [hours, setHours] = useState<Hours | null>(null)
  useEffect(() => {
    if (idea.lat === undefined || idea.lon === undefined || !idea.scheduledDay || !navigator.onLine) return
    const ac = new AbortController()
    hoursFor(idea.id, idea.title, idea.lat, idea.lon, ac.signal).then(setHours, () => {})
    return () => ac.abort()
  }, [idea.id, idea.title, idea.lat, idea.lon, idea.scheduledDay])
  if (!hours || !idea.scheduledDay) return null
  const day = openAt(hours, idea.scheduledDay)
  const timed = idea.scheduledTime ? openAt(hours, idea.scheduledDay, idea.scheduledTime) : day
  const bad = !day.open || !timed.open
  return (
    <div className={`px-4 text-[11px] ${bad ? 'font-semibold text-red-400' : 'text-muted'}`}>
      {!day.open ? '⚠ Closed this day' : !timed.open ? `⚠ Probably closed at ${idea.scheduledTime} (${day.hours})` : day.hours.startsWith('open') ? day.hours : `Open ${day.hours}`}
    </div>
  )
}
