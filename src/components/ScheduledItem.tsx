import { useState, type HTMLAttributes } from 'react'
import { useTrip } from '../trip'
import { mapsLink } from '../lib/maps'
import { nextOrder } from '../lib/schedule'
import { editIdea, scheduleIdea, unscheduleIdea } from '../lib/db'
import IdeaThumb from './IdeaThumb'
import DayPicker from './DayPicker'
import IdeaForm from './IdeaForm'
import Icon, { type IconName } from './Icon'
import Sheet from './Sheet'
import PlaceCard, { usePlaceCardLabel } from './PlaceCard'
import type { Idea } from '../types'

export default function ScheduledItem({ idea, handle }: { idea: Idea; handle?: HTMLAttributes<HTMLElement> }) {
  const { trip, ideas } = useTrip()
  const card = usePlaceCardLabel()
  const [panel, setPanel] = useState<'menu' | 'move' | 'edit' | 'ja' | null>(null)

  const row = (icon: IconName, label: string, onClick: () => void) => (
    <button className="btn min-h-13 justify-start gap-3 text-base" onClick={onClick}>
      <Icon name={icon} className="h-5 w-5 text-muted" />
      {label}
    </button>
  )

  return (
    <div className={`flex items-center gap-2 rounded-2xl border border-line bg-surface2 p-2 pr-3 transition ${idea.done ? 'opacity-60' : ''}`}>
      {handle && (
        <span {...handle} className="flex min-h-11 w-6 shrink-0 touch-none items-center justify-center text-muted" aria-label="Drag to reorder">
          <Icon name="grip" className="h-5 w-5" />
        </span>
      )}
      <button
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-90 ${
          idea.done ? 'border-ok bg-ok text-black' : 'border-surface3 text-transparent'
        }`}
        onClick={() => editIdea(trip.id, idea.id, { done: !idea.done })}
        aria-label={idea.done ? 'Mark not done' : 'Mark done'}
      >
        <Icon name="check" className="h-4 w-4" />
      </button>
      <button className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left" onClick={() => setPanel('menu')}>
        <IdeaThumb idea={idea} size={38} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate font-semibold ${idea.done ? 'line-through' : ''}`}>{idea.title}</span>
          <span className="block truncate text-xs text-muted">
            {[idea.scheduledTime, idea.placeName, idea.city].filter(Boolean).join(' · ')}
          </span>
        </span>
      </button>

      {panel === 'menu' && (
        <Sheet title={idea.title} onClose={() => setPanel(null)}>
          <div className="flex flex-col gap-2">
            <a className="btn min-h-13 justify-start gap-3 text-base" href={mapsLink(idea)} target="_blank" rel="noreferrer">
              <Icon name="pin" className="h-5 w-5 text-muted" /> Open in Maps
            </a>
            {row('swap', 'Move to another day', () => setPanel('move'))}
            {row('undo', 'Send back to pool', () => {
              unscheduleIdea(trip.id, idea.id)
              setPanel(null)
            })}
            {card && idea.lat !== undefined && idea.lon !== undefined && row('chat', card.label, () => setPanel('ja'))}
            {row('edit', 'Edit', () => setPanel('edit'))}
          </div>
        </Sheet>
      )}
      {panel === 'move' && (
        <DayPicker
          title="Move to day"
          city={idea.city}
          current={idea.scheduledDay}
          onPick={(d) => scheduleIdea(trip.id, idea.id, d, nextOrder(ideas, d))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'ja' && <PlaceCard name={idea.title} lat={idea.lat!} lon={idea.lon!} onClose={() => setPanel(null)} />}
      {panel === 'edit' && <IdeaForm idea={idea} onClose={() => setPanel(null)} />}
    </div>
  )
}
