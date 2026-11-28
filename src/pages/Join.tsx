import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { displayName, useAuth } from '../auth'
import { joinTrip, lookupInvite, saveMember } from '../lib/db'
import Icon from '../components/Icon'
import Logo from '../components/Logo'

export default function Join() {
  const { code } = useParams()
  const { user } = useAuth()
  const nav = useNavigate()
  const [invite, setInvite] = useState<{ tripId: string; tripName: string } | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    lookupInvite(code!)
      .then(setInvite)
      .catch(() => setInvite(null))
  }, [code])

  const join = async () => {
    setBusy(true)
    setError('')
    try {
      await joinTrip(invite!.tripId, user!.uid)
      saveMember(invite!.tripId, user!.uid, displayName(user!))
      nav(`/t/${invite!.tripId}`, { replace: true })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mb-5 flex justify-center">
          <Logo size={56} />
        </div>
        {invite === undefined ? (
          <p className="text-muted">Checking invite…</p>
        ) : invite === null ? (
          <>
            <h1 className="display text-2xl font-semibold">Invite not found</h1>
            <p className="mt-2 text-muted">This link is not valid, or you are offline.</p>
            <Link to="/" className="btn mt-6 w-full">
              Back to trips
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">You have been invited to</p>
            <h1 className="display mt-1 text-4xl font-semibold">{invite.tripName}</h1>
            <button className="btn btn-primary mt-8 min-h-13 w-full text-base" disabled={busy} onClick={join}>
              <Icon name="userPlus" /> Join trip
            </button>
            {error && <p className="mt-4 text-sm text-accent">{error}</p>}
          </>
        )}
      </div>
    </main>
  )
}
