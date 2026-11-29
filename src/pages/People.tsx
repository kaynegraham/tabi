import { useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import InviteSheet from '../components/InviteSheet'
import PersonCard from '../components/PersonCard'
import Avatar from '../components/Avatar'
import Icon from '../components/Icon'
import { deleteTrip, leaveTrip, publishShare, renameMember, revokeShare } from '../lib/db'
import Sheet from '../components/Sheet'
import { sharedPlan } from '../lib/sharePlan'
import { toast } from '../lib/toast'
import { setSharing, useSharing } from '../lib/liveLocation'
import { distanceKm, fmtDistance } from '../lib/geo'
import { untilText } from '../lib/transport'

export default function People() {
  const { trip, members, others, ideas, stops, flights, days, cityOn } = useTrip()
  const { user } = useAuth()
  const nav = useNavigate()
  const sharing = useSharing(trip.id)
  const me = members.find((m) => m.id === user!.uid)
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [nick, setNick] = useState('')
  const isOwner = trip.ownerId === user!.uid
  const link = trip.shareToken ? `${window.location.origin}/s/${trip.shareToken}` : ''

  const share = async () => {
    setBusy(true)
    try {
      await publishShare(trip, user!.uid, sharedPlan({ trip, ideas, stops, flights, days, cityOn }))
      toast(trip.shareToken ? 'Shared plan updated' : 'Share link created')
    } catch {
      toast('Could not create the link. Check the security rules are published.', 'error')
    }
    setBusy(false)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast('Link copied')
    } catch {
      toast('Could not copy', 'error')
    }
  }

  const leave = async () => {
    if (!confirm(`Leave ${trip.name}? You will lose access unless someone invites you again.`)) return
    try {
      await leaveTrip(trip.id, user!.uid)
      nav('/', { replace: true })
    } catch {
      toast('Could not leave the trip', 'error')
    }
  }

  const remove = async () => {
    if (!confirm(`Delete ${trip.name} for everyone? All its ideas, photos, spending and notes will be gone. This cannot be undone.`)) return
    setBusy(true)
    try {
      await deleteTrip(trip)
      nav('/', { replace: true })
    } catch {
      toast('Could not delete the trip', 'error')
      setBusy(false)
    }
  }
  const [inviting, setInviting] = useState(false)
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null)
  const waiting = members.filter((m) => !m.saved && m.name === 'Someone').length

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <div className="card divide-y divide-line overflow-hidden">
        {members.map((m) => (
          <div key={m.id} className="flex items-center gap-4 p-4">
            <Avatar name={m.name} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {m.id !== user!.uid && !m.id.startsWith('demo-') ? (
                  <button className="text-left underline-offset-2 lg:hover:underline" onClick={() => setViewing(m)}>
                    {m.name}
                  </button>
                ) : (
                  m.name
                )}
                {m.id === user!.uid && <span className="ml-2 text-sm font-normal text-muted">You</span>}
              </div>
              <div className="text-sm text-muted">{m.id === trip.ownerId ? 'Organiser' : 'Member'}</div>
              {m.lat !== undefined && m.lon !== undefined && m.seenAt && (
                <a className="mt-0.5 inline-block text-xs font-medium text-accent" href={`https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lon}`} target="_blank" rel="noreferrer">
                  📍 {untilText(Date.now() - m.seenAt) === 'now' ? 'Just now' : `${untilText(Date.now() - m.seenAt)} ago`}
                  {m.id !== user!.uid && me?.lat !== undefined && me?.lon !== undefined && ` · ${fmtDistance(distanceKm({ lat: me.lat, lon: me.lon }, { lat: m.lat, lon: m.lon }))} from you`}
                </a>
              )}
            </div>
            <button
              className="btn btn-icon btn-sm"
              aria-label={`Rename ${m.name}`}
              onClick={() => {
                setRenaming(m)
                setNick(m.nick ?? (m.name === 'Someone' ? '' : m.name))
              }}
            >
              <Icon name="edit" className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      <section className="guest-hide card flex items-center gap-3 p-4">
        <span className="text-2xl">📍</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">Share my location</div>
          <div className="text-xs text-muted">{sharing ? 'The group can see where you are while Tabi is open. Switch off any time.' : 'Off. Turn on to let everyone in the trip see roughly where you are, handy for meeting up.'}</div>
        </div>
        <button
          className={`btn btn-sm ${sharing ? 'btn-primary' : ''}`}
          onClick={() => {
            if (!sharing && !confirm('Share your location with everyone in this trip while the app is open?')) return
            setSharing(trip.id, user!.uid, !sharing)
          }}
        >
          {sharing ? 'Sharing' : 'Share'}
        </button>
      </section>

      {others.length > 0 && (
        <section>
          <h2 className="display mb-2 px-1 text-lg font-semibold">Not in this trip</h2>
          <div className="card divide-y divide-line overflow-hidden">
            {others.map((m) => (
              <div key={m.id} className="flex items-center gap-4 p-4">
                <Avatar name={m.name} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{m.name}</div>
                  <div className="text-sm text-muted">Appears in this trip's spending or notes</div>
                </div>
                <button
                  className="btn btn-icon btn-sm"
                  aria-label={`Rename ${m.name}`}
                  onClick={() => {
                    setRenaming(m)
                    setNick(m.nick ?? (m.name === 'Someone' ? '' : m.name))
                  }}
                >
                  <Icon name="edit" className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {waiting > 0 && <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">{waiting === 1 ? 'One person' : `${waiting} people`} will show by name once they open this trip.</p>}

      <button className="guest-hide btn btn-primary min-h-13 text-base" onClick={() => setInviting(true)}>
        <Icon name="userPlus" /> Invite someone
      </button>
      <p className="text-sm text-muted">Everyone in the trip can add ideas, plan days, log spending and share photos.</p>
      {isOwner && (
        <section className="guest-hide card p-5">
          <h2 className="display text-xl font-semibold">Share a read-only link</h2>
          <p className="mt-1 text-sm text-muted">Anyone with the link can see the days, places and flights, without signing in. Money, photos, notes and people stay private. Refresh it after you change the plan.</p>
          {link ? (
            <>
              <p className="mt-3 rounded-2xl border border-line bg-surface2 p-3 text-sm break-all select-all">{link}</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button className="btn" onClick={copy}>
                  <Icon name="copy" className="h-4 w-4" /> Copy
                </button>
                <button className="btn" disabled={busy} onClick={share}>
                  Update
                </button>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true)
                    await revokeShare(trip).catch(() => toast('Could not turn it off', 'error'))
                    setBusy(false)
                  }}
                >
                  Turn off
                </button>
              </div>
            </>
          ) : (
            <button className="btn mt-3" disabled={busy} onClick={share}>
              Create a link
            </button>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2 pt-2">
        {members.length > 1 && (
          <button className="guest-hide btn text-red-400" onClick={leave}>
            Leave this trip
          </button>
        )}
        {isOwner && (
          <button className="btn text-red-400" disabled={busy} onClick={remove}>
            <Icon name="trash" className="h-4 w-4" /> Delete this trip
          </button>
        )}
      </section>

      {renaming && (
        <Sheet title="Rename" onClose={() => setRenaming(null)}>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              renameMember(trip.id, renaming.id, nick)
              setRenaming(null)
            }}
          >
            <input maxLength={LIMITS.nick} className="input" autoFocus placeholder="Name everyone sees" value={nick} onChange={(e) => setNick(e.target.value)} />
            <p className="text-xs text-muted">Shown across this trip: spending, the trip log, photos and People. Leave it empty to go back to their own name.</p>
            <button className="btn btn-primary min-h-12">Save</button>
          </form>
        </Sheet>
      )}
      {viewing && (
        <Sheet title={viewing.name} onClose={() => setViewing(null)}>
          <PersonCard uid={viewing.id} fallbackName={viewing.name} />
        </Sheet>
      )}
      {inviting && <InviteSheet onClose={() => setInviting(false)} />}
    </div>
  )
}
