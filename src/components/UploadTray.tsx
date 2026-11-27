import { cancelAll, clearFinished, pause, resume, retryFailed, useUploads } from '../lib/uploads'

const bytes = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(n >= 1e10 ? 1 : 2)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)
const eta = (s: number) => (s < 90 ? 'about a minute' : s < 5400 ? `about ${Math.round(s / 60)} min` : `about ${(s / 3600).toFixed(1)} h`)

// What the upload queue is doing: overall progress, speed, and the photos that are in flight or failed.
export default function UploadTray() {
  const u = useUploads()
  if (u.total === 0) return null

  const finished = u.done + u.skipped
  const over = finished + u.failed === u.total && u.active === 0
  const pct = u.bytesTotal ? Math.min(100, (u.bytesSent / u.bytesTotal) * 100) : 0
  const left = u.speed > 0 ? (u.bytesTotal - u.bytesSent) / u.speed : 0
  const title = over
    ? u.failed
      ? `${u.done} uploaded, ${u.failed} failed`
      : `${u.done} ${u.done === 1 ? 'photo' : 'photos'} uploaded${u.skipped ? `, ${u.skipped} already there` : ''}`
    : u.paused
      ? 'Paused'
      : u.offline
        ? 'Waiting for a connection'
        : `Uploading ${Math.min(finished + u.active, u.total).toLocaleString()} of ${u.total.toLocaleString()}`

  return (
    <div className="card flex flex-col gap-3 p-4" role="status" aria-live="polite">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-semibold">{title}</h3>
        {!over && !u.paused && (
          <button className="btn btn-sm" onClick={pause}>
            Pause
          </button>
        )}
        {!over && u.paused && (
          <button className="btn btn-sm btn-primary" onClick={resume}>
            Resume
          </button>
        )}
        {u.failed > 0 && (
          <button className="btn btn-sm btn-primary" onClick={retryFailed}>
            Retry {u.failed}
          </button>
        )}
        {over ? (
          <button className="btn btn-sm" onClick={u.failed ? cancelAll : clearFinished}>
            {u.failed ? 'Dismiss' : 'Done'}
          </button>
        ) : (
          <button className="btn btn-sm" onClick={() => confirm('Stop uploading? Photos already added stay. The rest are not added.') && cancelAll()}>
            Cancel
          </button>
        )}
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-surface3" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm text-muted">
        {bytes(u.bytesSent)} of {bytes(u.bytesTotal)}
        {u.speed > 0 && !u.paused ? ` · ${bytes(u.speed)}/s${left > 0 ? ` · ${eta(left)} left` : ''}` : ''}
      </p>
      {!over && !u.paused && <p className="text-xs text-muted">Keep Tabi open while this runs. It carries on if you switch pages, and picks up where it left off if the connection drops.</p>}

      {u.shown.length > 0 && (
        <ul className="flex flex-col gap-2">
          {u.shown.map((i) => (
            <li key={i.n} className="flex flex-col gap-1">
              <div className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{i.name}</span>
                <span className={`shrink-0 text-xs ${i.status === 'failed' ? 'text-red-400' : 'text-muted'}`}>
                  {i.status === 'failed' ? 'Failed' : i.status === 'queued' ? 'Waiting' : i.status === 'paused' ? 'Paused' : i.status === 'preparing' ? 'Preparing' : i.status === 'saving' ? 'Saving' : `${Math.round((i.sent / Math.max(1, i.size)) * 100)}%`}
                </span>
              </div>
              {(i.status === 'uploading' || i.status === 'preparing') && (
                <div className="h-1 overflow-hidden rounded-full bg-surface3">
                  <div className="h-full rounded-full bg-accent/70" style={{ width: `${(i.sent / Math.max(1, i.size)) * 100}%` }} />
                </div>
              )}
              {(i.error || i.note) && <p className={`text-xs ${i.error ? 'text-red-400' : 'text-muted'}`}>{i.error ?? i.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
