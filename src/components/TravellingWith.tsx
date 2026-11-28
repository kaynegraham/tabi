import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import Avatar from './Avatar'
import Icon from './Icon'

export default function TravellingWith() {
  const { trip, members } = useTrip()
  return (
    <Link to={`/t/${trip.id}/people`} className="card flex items-center gap-3 p-3 transition active:scale-[0.99]">
      <div className="flex -space-x-2">
        {members.slice(0, 5).map((m) => (
          <span key={m.id} className="rounded-full ring-2 ring-surface">
            <Avatar name={m.name} size={32} />
          </span>
        ))}
      </div>
      <span className="min-w-0 flex-1 truncate text-sm">{members.length > 1 ? members.map((m) => m.name.split(' ')[0]).join(', ') : 'Just you so far. Invite someone'}</span>
      <Icon name="arrow" className="h-4 w-4 text-muted" />
    </Link>
  )
}
