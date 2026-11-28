import { useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useTrip } from '../trip'
import { saveDayNote } from '../lib/db'
import Sheet from './Sheet'
import { fmtDay } from '../lib/dates'

export default function DayNote({ day, compact = false }: { day: string; compact?: boolean }) {
  const { trip } = useTrip()
  const note = trip.dayNotes?.[day] ?? ''
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note)

  return (
    <>
      <button
        className={`text-left text-sm ${note ? 'rounded-xl bg-surface2 px-3 py-2 whitespace-pre-wrap' : 'text-muted underline-offset-2 lg:hover:underline'} ${compact ? 'mb-2 w-full text-xs' : 'mb-2'}`}
        onClick={() => (setText(note), setEditing(true))}
      >
        {note || '📝 Add a note for the day'}
      </button>
      {editing && (
        <Sheet title={`Note for ${fmtDay(day)}`} onClose={() => setEditing(false)}>
          <div className="flex flex-col gap-4">
            <textarea maxLength={LIMITS.dayNote} className="input py-3" rows={6} autoFocus placeholder="Meeting point, dress code, reminders…" value={text} onChange={(e) => setText(e.target.value)} />
            <button
              className="btn btn-primary min-h-12"
              onClick={() => {
                saveDayNote(trip.id, day, text)
                setEditing(false)
              }}
            >
              Save
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
