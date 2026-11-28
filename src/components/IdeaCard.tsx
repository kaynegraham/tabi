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
const prioText = { must: 'text-accent', keen: 'text-fg', maybe: 'text-muted' }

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
    <div className="relative border-b border-line py-4">
      <button className="flex w-full items-start gap-3.5 text-left" onClick={onEdit}>
        {photo ? (
          <img src={photo} alt="" loading="lazy" onError={() => setBad(true)} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
        ) : (
          <CategoryTile value={idea.category} size={56} />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 text-[12px] tracking-wide text-muted">
            <span className={`h-1.5 w-1.5 rounded-full ${prioBar[idea.priority]}`} aria-hidden />
            <span className={prioText[idea.priority]}>{priority(idea.priority).label}</span>
            <span>{idea.city}</span>
            <span>{category(idea.category).label}</span>
          </span>
          <span className="mt-1 block text-[17px] leading-snug font-medium">{idea.title}</span>
          {idea.notes && <span className="mt-1 line-clamp-2 block text-sm text-muted">{idea.notes}</span>}
          <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {distance && <span className="rounded-full border border-line px-2 py-0.5 text-fg">{distance}</span>}
            {idea.scheduledDay && <span className="rounded-full border border-line px-2 py-0.5 text-fg">{fmtDay(idea.scheduledDay)}</span>}
            {bothKeen(idea, trip.memberIds.length) && <span className="rounded-full border border-ok/40 px-2 py-0.5 text-ok">Both keen</span>}
            <span className="inline-flex items-center gap-1.5">
              <Avatar name={idea.addedByName} size={16} />
              {idea.addedByName}
            </span>
          </span>
        </span>
      </button>
        <div className="mt-3 flex items-center gap-2 pl-[70px]">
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
            <button className="btn btn-sm shrink-0 px-2.5 text-[13px]" onClick={() => setJa(true)} aria-label={`${card.short}: ${card.label.toLowerCase()}`}>
              {card.short}
            </button>
          )}
          {actions}
        </div>
      {ja && <PlaceCard name={idea.title} lat={idea.lat!} lon={idea.lon!} onClose={() => setJa(false)} />}
    </div>
  )
}
