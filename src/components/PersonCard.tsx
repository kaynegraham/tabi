import { useState } from 'react'
import { useAuth } from '../auth'
import { DETAIL_FIELDS, DETAIL_LABELS, fmtBirthday, follow, saveNote, unfollow, useFollowing, useTheirProfile } from '../lib/social'
import { toast } from '../lib/toast'
import Avatar from './Avatar'
import Icon from './Icon'

// Someone else's profile: their card, the details they share with you, follow or unfollow, and your own private note.
export default function PersonCard({ uid, fallbackName }: { uid: string; fallbackName?: string }) {
  const { user } = useAuth()
  const me = user!.uid
  const { card, details, note } = useTheirProfile(me, uid)
  const following = useFollowing(me)
  const isFollowing = following.some((f) => f.id === uid)
  const [draft, setDraft] = useState<string | null>(null)
  const name = card?.name || fallbackName || 'Someone'
  const shown = DETAIL_FIELDS.filter((f) => details?.[f])

  if (uid === me) return <p className="text-muted">This is you. Edit your profile from your account.</p>

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <Avatar name={name} size={64} />
        <div className="min-w-0 flex-1">
          <div className="display truncate text-2xl">{name}</div>
          {card?.homeCity && <div className="text-sm text-muted">From {card.homeCity}</div>}
        </div>
        <button
          className={`btn ${isFollowing ? '' : 'btn-primary'}`}
          aria-pressed={isFollowing}
          onClick={async () => {
            if (isFollowing) {
              await unfollow(me, uid)
              toast(`Stopped following ${name}`)
            } else {
              await follow(me, { id: uid, name })
              toast(`Following ${name}. They can now see the details you share.`)
            }
          }}
        >
          {isFollowing ? 'Following' : 'Follow'}
        </button>
      </div>

      {card?.style && card.style.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {card.style.map((s) => (
            <span key={s} className="chip">
              {s}
            </span>
          ))}
        </div>
      )}

      {shown.length > 0 ? (
        <dl className="grid gap-2">
          {shown.map((f) => (
            <div key={f} className="rounded-2xl bg-surface2 px-4 py-3">
              <dt className="text-xs text-muted">{DETAIL_LABELS[f]}</dt>
              <dd className="font-medium">{f === 'birthday' ? fmtBirthday(details?.[f]) : details?.[f]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted">{name} has not shared any details with you. People see your details once you follow them.</p>
      )}

      <div>
        <label className="label" htmlFor="person-note">
          Your note about {name}
        </label>
        <textarea
          id="person-note"
          className="input py-3"
          rows={2}
          maxLength={2000}
          placeholder="Only you can see this. Coffee order, hates early starts…"
          value={draft ?? note}
          onChange={(e) => setDraft(e.target.value)}
        />
        {draft !== null && draft !== note && (
          <button
            className="btn btn-sm mt-2"
            onClick={async () => {
              await saveNote(me, uid, draft)
              setDraft(null)
              toast('Note saved')
            }}
          >
            <Icon name="check" className="h-4 w-4" /> Save note
          </button>
        )}
      </div>
    </div>
  )
}
