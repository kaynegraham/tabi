import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import Icon from './Icon'

// A hotel name that opens that hotel on the map.
export default function StayLink({ name, className = '', icon = 'h-3.5 w-3.5' }: { name: string; className?: string; icon?: string }) {
  const { trip } = useTrip()
  return (
    <Link
      to={`/t/${trip.id}/map?stay=${encodeURIComponent(name)}`}
      // the calendar cell around it is a button, so clicks and keys must not also select the day
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      title={`Show ${name} on the map`}
      className={`inline-flex max-w-full min-w-0 items-center gap-1 transition lg:hover:text-fg ${className}`}
    >
      <Icon name="bed" className={`${icon} shrink-0`} /> <span className="truncate">{name}</span>
    </Link>
  )
}
