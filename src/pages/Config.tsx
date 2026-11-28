import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { sendEmailVerification } from 'firebase/auth'
import { auth } from '../firebase'
import { apiFetch } from '../lib/api'
import { toast } from '../lib/toast'
import Logo from '../components/Logo'
import Icon from '../components/Icon'
import { PLUGINS, type PluginDef, type PluginStatus } from '../../api/_lib/plugins'

interface State {
  plugins: PluginStatus[]
  canSave: boolean
}

export default function Config() {
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState('')
  const [unverified, setUnverified] = useState(false)

  useEffect(() => {
    // a fresh token, so an email verified a minute ago counts
    Promise.resolve(auth.currentUser?.getIdToken(true).catch(() => undefined))
      .then(() => apiFetch('/api/config?admin=1'))
      .then(async (r) => {
        const body = await r.json().catch(() => ({}))
        if (body.unverified) setUnverified(true)
        if (!r.ok) throw new Error(body.error ?? `The server answered ${r.status}`)
        setState(body as State)
      })
      .catch((e: Error) => setError(e.message === 'Failed to fetch' ? 'Settings need a connection. Try again when you are back online.' : e.message))
  }, [])

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 pb-20 pt-[calc(1rem+env(safe-area-inset-top))]">
      <header className="flex items-center gap-3 py-4">
        <Link to="/" className="btn btn-icon btn-sm" aria-label="Back to trips">
          <Icon name="back" className="h-4 w-4" />
        </Link>
        <Logo size={32} />
        <h1 className="display text-2xl font-semibold">Plugins and settings</h1>
      </header>
      <p className="text-muted">
        Optional extras for this copy of Tabi. Keys saved here are stored where only the server can read them, and are never shown again.
        A value set as an environment variable is used unless you save a different one here.
      </p>

      {error && <p className="mt-6 rounded-2xl border border-line bg-surface p-4 text-sm">{error}</p>}
      {unverified && auth.currentUser && (
        <button
          className="btn btn-sm mt-3"
          onClick={() =>
            sendEmailVerification(auth.currentUser!)
              .then(() => toast(`Verification email sent to ${auth.currentUser!.email}`))
              .catch(() => toast('Could not send the email. Try again in a minute.', 'error'))
          }
        >
          Send the verification email again
        </button>
      )}
      {!state && !error && <div className="mt-6 h-40 animate-pulse rounded-3xl bg-surface2" />}
      {state && !state.canSave && (
        <p className="mt-6 rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
          Saving here needs the Firebase service account on the server (<code>FIREBASE_SERVICE_ACCOUNT</code>). Run <code>npm run setup</code>, or set the
          environment variables listed in <code>.env.example</code> instead.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-4">
        {state &&
          PLUGINS.map((def) => {
            const status = state.plugins.find((p) => p.id === def.id)
            return status ? <PluginCard key={def.id} def={def} status={status} canSave={state.canSave} onSaved={(plugins) => setState({ ...state, plugins })} /> : null
          })}
      </div>
    </div>
  )
}

function PluginCard({ def, status, canSave, onSaved }: { def: PluginDef; status: PluginStatus; canSave: boolean; onSaved: (p: PluginStatus[]) => void }) {
  const [values, setValues] = useState<Record<string, string>>({})
  const limitText = values.monthlyLimit?.trim() ?? ''
  const badLimit = limitText !== '' && !(/^\d{1,6}$/.test(limitText) && Number(limitText) >= 1 && Number(limitText) <= 100_000)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const changed = Object.keys(values).length > 0

  const post = async (body: object) => {
    setBusy(true)
    setResult(null)
    try {
      const r = await apiFetch('/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plugin: def.id, ...body }) })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error ?? `The server answered ${r.status}`)
      return data
    } catch (e) {
      setResult({ ok: false, message: (e as Error).message })
      return null
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    if (badLimit) return
    const data = await post({ values })
    if (data?.plugins) {
      onSaved(data.plugins)
      setValues({})
      toast(`${def.name} saved. Reload open tabs to pick it up.`)
    }
  }

  const clear = async () => {
    const data = await post({ values: Object.fromEntries(def.fields.map((f) => [f.name, null])) })
    if (data?.plugins) {
      onSaved(data.plugins)
      setValues({})
      toast(`${def.name} cleared`)
    }
  }

  const test = async () => {
    const data = await post({ test: true })
    if (data) setResult(data)
  }

  const fromPage = def.fields.some((f) => status.fields[f.name]?.source === 'page')

  return (
    <section className="card p-5" aria-labelledby={`plugin-${def.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={`plugin-${def.id}`} className="text-lg font-semibold">
            <span aria-hidden>{def.emoji}</span> {def.name}
          </h2>
          <p className="mt-1 text-sm text-muted">{def.blurb}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${status.on ? 'bg-emerald-500/15 text-emerald-400' : 'bg-surface2 text-muted'}`}>
          {status.on ? 'On' : 'Off'}
        </span>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted underline underline-offset-2">How to set it up</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
          {def.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </details>

      <div className="mt-4 flex flex-col gap-3">
        {def.fields.map((f) => {
          const st = status.fields[f.name]
          const id = `${def.id}-${f.name}`
          const hint = st?.source === 'env' ? `Set by ${f.env[0]}` : st?.set && f.secret ? 'Saved. Type to replace.' : f.placeholder
          return (
            <div key={f.name}>
              <label htmlFor={id} className="mb-1 block text-sm font-medium">
                {f.label}
              </label>
              {f.options ? (
                <select
                  id={id}
                  className="input"
                  value={values[f.name] ?? st?.value ?? ''}
                  disabled={!canSave}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                >
                  <option value="">Choose…</option>
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  className="input"
                  type={f.secret ? 'password' : 'text'}
                  inputMode={f.name === 'monthlyLimit' ? 'numeric' : undefined}
                  maxLength={4000}
                  aria-invalid={f.name === 'monthlyLimit' && badLimit}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={hint}
                  value={values[f.name] ?? (f.secret ? '' : (st?.value ?? ''))}
                  disabled={!canSave}
                  onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
                />
              )}
              {f.help && <p className="mt-1 text-xs text-muted">{f.help}</p>}
            </div>
          )
        })}
      </div>

      {badLimit && <p className="mt-3 text-sm text-accent">The monthly limit must be a whole number from 1 to 100,000, or blank for no limit.</p>}
      {result && (
        <p role="status" className={`mt-3 text-sm ${result.ok ? 'text-emerald-400' : 'text-accent'}`}>
          {result.message}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-white btn-sm" disabled={!canSave || !changed || busy} onClick={save}>
          Save
        </button>
        {def.testable && (
          <button className="btn btn-sm" disabled={busy || !status.on} onClick={test}>
            Test
          </button>
        )}
        {fromPage && (
          <button className="btn btn-sm" disabled={busy} onClick={clear}>
            Clear saved values
          </button>
        )}
      </div>
    </section>
  )
}
