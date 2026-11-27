import { useTrip } from '../trip'
import { toast } from '../lib/toast'
import Icon from './Icon'
import Sheet from './Sheet'

export default function InviteSheet({ onClose }: { onClose: () => void }) {
  const { trip } = useTrip()
  const link = `${window.location.origin}/join/${trip.inviteCode}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast('Link copied')
    } catch {
      toast('Could not copy. Select the link instead.', 'error')
    }
  }

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.name, text: `Join ${trip.name} on Tabi`, url: link })
        return
      } catch {
        // cancelled
      }
    }
    copy()
  }

  return (
    <Sheet title="Invite to trip" onClose={onClose}>
      <p className="mb-4 text-muted">Anyone with this link can join {trip.name} and add to it. {trip.memberIds.length} in the trip now.</p>
      <p className="mb-4 rounded-2xl border border-line bg-surface2 p-3.5 text-sm break-all select-all">{link}</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn min-h-12" onClick={copy}>
          <Icon name="copy" className="h-4 w-4" /> Copy
        </button>
        <button className="btn btn-primary min-h-12" onClick={share}>
          <Icon name="userPlus" className="h-4 w-4" /> Share
        </button>
      </div>
    </Sheet>
  )
}
