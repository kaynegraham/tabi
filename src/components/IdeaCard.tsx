import { useState, type ReactNode } from 'react'
import { useTrip } from '../trip'
import { category, priority } from '../lib/constants'
import { mapsLink } from '../lib/maps'
import { fmtDay } from '../lib/dates'
import CategoryTile from './CategoryTile'
import Avatar from './Avatar'
import Icon from './Icon'
import Votes, { bothKeen } from './Votes'
import PlaceCard, { usePlaceCardLabel } from './PlaceCard'
import type { Idea } from '../types'

const prioBar = { must: 'bg-accent', keen: 'bg-keen', maybe: 'bg-maybe' }
const prioText = { must: 'text-accent', keen: 'text-keen', maybe: 'text-muted' }

export default function IdeaCard({
  idea,
  onEdit,
  actions,
  distance,
}: {
  idea: Idea
  onEdit: () => void
  actions?: ReactNode
  distance?: string
}) {
  const { trip } = useTrip()
  const [bad, setBad] = useState(false)
  const [ja, setJa] = useState(false)
  const card = usePlaceCardLabel()
  const photo = idea.imageUrl && !bad ? idea.imageUrl : ''

  return (
    <div className="card relative overflow-hidden transition lg:hover:border-surface3">
      <span className={`absolute inset-y-0 left-0 z-10 w-1 ${prioBar[idea.priority]}`} />
      {photo && (
        <button className="relative block h-36 w-full" onClick={onEdit} aria-label="Edit">
          <img src={photo} alt="" loading="lazy" onError={() => setBad(true)} className="h-full w-full object-cover" />
          <span className="absolute inset-0" style={{ background: 'linear-gradient(to top, var(--surface), transparent 65%)' }} />
        </button>
      )}
      <div className={`p-4 pl-5 ${photo ? '-mt-6 relative' : ''}`}>
        <button className="flex w-full items-start gap-3 text-left" onClick={onEdit}>
          {!photo && <CategoryTile value={idea.category} />}
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] leading-snug font-semibold">{idea.title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
              <span className={`font-semibold ${prioText[idea.priority]}`}>{priority(idea.priority).label}</span>
              <span>·</span>
              <span>{idea.city}</span>
              <span>·</span>
              <span>{category(idea.category).label}</span>
              {distance && <span className="rounded-full bg-surface2 px-2 py-0.5 text-xs font-medium text-fg">{distance}</span>}
              {idea.scheduledDay && (
                <span className="rounded-full bg-surface2 px-2 py-0.5 text-xs font-medium text-fg">{fmtDay(idea.scheduledDay)}</span>
              )}
              {bothKeen(idea, trip.memberIds.length) && (
                <span className="rounded-full bg-ok/15 px-2 py-0.5 text-xs font-semibold text-ok">Both keen</span>
              )}
            </span>
            {idea.notes && <span className="mt-2 line-clamp-2 block text-sm text-muted">{idea.notes}</span>}
            <span className="mt-2 flex items-center gap-1.5 text-xs text-muted">
              <Avatar name={idea.addedByName} size={18} />
              {idea.addedByName}
            </span>
          </span>
        </button>
        <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
          <Votes idea={idea} />
          <span className="flex-1" />
          <a className="btn btn-icon btn-sm" href={mapsLink(idea)} target="_blank" rel="noreferrer" aria-label="Open in Maps">
            <Icon name="pin" className="h-4 w-4" />
          </a>
          {idea.link && (
            <a className="btn btn-icon btn-sm" href={idea.link} target="_blank" rel="noreferrer" aria-label="Open link">
              <Icon name="link" className="h-4 w-4" />
            </a>
          )}
          {card && idea.lat !== undefined && idea.lon !== undefined && (
            <button className="btn btn-sm shrink-0 px-2.5 text-[13px]" onClick={() => setJa(true)} aria-label={card.label}>
              {card.short}
            </button>
          )}
          {actions}
        </div>
      </div>
      {ja && <PlaceCard name={idea.title} lat={idea.lat!} lon={idea.lon!} onClose={() => setJa(false)} />}
    </div>
  )
}
