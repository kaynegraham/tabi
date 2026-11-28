import { useEffect, useState } from 'react'
import { useTrip } from '../trip'
import { backupTrip, driveConfigured, driveReady, driveState, folderUrl, forgetDrive, type DriveState } from '../lib/gdrive'
import { toast } from '../lib/toast'
import { useOnline } from '../lib/useOnline'
import Icon from '../components/Icon'

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h ago` : new Date(t).toLocaleDateString()
}

export default function Backup() {
  const { trip } = useTrip()
  const online = useOnline()
  const [state, setState] = useState<DriveState | null>(() => driveState(trip.id))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  const run = async () => {
    setError('')
    setBusy('Connecting to Google…')
    try {
      const s = await backupTrip(trip.id, trip.name, setBusy)
      setState(s)
      toast('Backed up to Google Drive')
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  // reopening the page tops the backup up, if Google has not asked to sign in again
  useEffect(() => {
    if (state && driveReady() && online && Date.now() - state.at > 3_600_000) run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:mx-0">
      <section className="card p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/12 text-2xl">☁️</span>
          <div>
            <h2 className="display text-xl font-semibold">Google Drive backup</h2>
            <p className="text-sm text-muted">Your own copy, in your own Drive.</p>
          </div>
        </div>
        <ul className="mt-4 flex flex-col gap-1.5 text-sm text-muted">
          <li>📸 Every photo as a real image file, dated and named by category.</li>
          <li>📓 Your trip log as a text file.</li>
          <li>🗂️ The whole plan (ideas, days, flights, spend, packing) as one JSON file.</li>
          <li>🔒 Tabi can only see the files it creates. Nothing else in your Drive.</li>
        </ul>

        {!driveConfigured ? (
          <p className="mt-4 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">Google sign-in is not set up on this site yet. It needs VITE_GOOGLE_CLIENT_ID (see the README).</p>
        ) : (
          <>
            <button className="btn btn-primary mt-5 min-h-13 w-full text-base" disabled={Boolean(busy) || !online} onClick={run}>
              <Icon name="download" /> {busy || (state ? 'Back up now' : 'Connect Google Drive and back up')}
            </button>
            {!online && <p className="mt-2 text-sm text-muted">Connect to the internet to back up.</p>}
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </>
        )}
      </section>

      {state && (
        <section className="card p-5">
          <h3 className="font-semibold">Status</h3>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
            <dt className="text-muted">Last backup</dt>
            <dd>{ago(state.at)}</dd>
            <dt className="text-muted">Photos in the trip</dt>
            <dd>{state.photos}</dd>
            <dt className="text-muted">Uploaded so far</dt>
            <dd>{state.uploaded}</dd>
            {state.skipped ? (
              <>
                <dt className="text-muted">Not copied</dt>
                <dd>{state.skipped} (RAW or HEIC photos with no viewing copy; the originals are safe in photo storage)</dd>
              </>
            ) : null}
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a className="btn" href={folderUrl(state.folderId)} target="_blank" rel="noreferrer">
              Open in Drive
            </a>
            <button
              className="btn"
              onClick={() => {
                forgetDrive(trip.id)
                setState(null)
              }}
            >
              Disconnect
            </button>
          </div>
          <p className="mt-4 text-xs text-muted">
            Backups run when you open this page and shortly after you add photos, while Google's sign-in is still active (about an hour). After that, tap Back up now. Each person in the trip can connect their own Drive. Disconnecting does not delete anything from Drive.
          </p>
        </section>
      )}
    </div>
  )
}
