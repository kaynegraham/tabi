import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { applyActionCode, checkActionCode, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth'
import { auth } from '../firebase'
import { TabiGlyph } from '../components/Logo'
import Logo from '../components/Logo'
import Icon from '../components/Icon'

// Where the links in Tabi's emails land: confirm an email address, choose a new password, or undo an email change.
// Set the Firebase Action URL to https://<your site>/auth/action so Firebase's own emails land here too.
type State = { step: 'working' } | { step: 'done'; title: string; text: string } | { step: 'failed'; text: string } | { step: 'password'; email: string }

const expired = 'That link has expired or was already used. Links work once and only for an hour. Ask for a new one from the sign-in screen.'

export default function AuthAction() {
  const [params] = useSearchParams()
  const mode = params.get('mode')
  const code = params.get('oobCode') ?? ''
  const back = (() => {
    const c = params.get('continueUrl')
    try {
      return c && new URL(c).origin === window.location.origin ? new URL(c).pathname : '/'
    } catch {
      return '/'
    }
  })()
  const [state, setState] = useState<State>({ step: 'working' })

  useEffect(() => {
    if (!code) return setState({ step: 'failed', text: 'This link is missing its code. Open it straight from the email, or ask for a new one.' })
    let cancelled = false
    const run = async () => {
      try {
        if (mode === 'verifyEmail' || mode === 'verifyAndChangeEmail') {
          await applyActionCode(auth, code)
          await auth.currentUser?.reload().catch(() => {})
          if (!cancelled) setState({ step: 'done', title: 'Email confirmed', text: 'Thanks. Your email address is confirmed, and you can carry on planning.' })
        } else if (mode === 'resetPassword') {
          const email = await verifyPasswordResetCode(auth, code)
          if (!cancelled) setState({ step: 'password', email })
        } else if (mode === 'recoverEmail') {
          const info = await checkActionCode(auth, code)
          await applyActionCode(auth, code)
          if (!cancelled)
            setState({ step: 'done', title: 'Email change undone', text: `Your account is back on ${info.data.email ?? 'your original address'}. If you did not change it, reset your password from the sign-in screen to be safe.` })
        } else if (mode === 'signIn') {
          // sign-in links are finished by the app itself on any page
          window.location.replace(`/${window.location.search}`)
        } else {
          setState({ step: 'failed', text: 'Tabi does not recognise this link. Open it straight from the email, or ask for a new one.' })
        }
      } catch {
        if (!cancelled) setState({ step: 'failed', text: expired })
      }
    }
    run()
    return () => {
      cancelled = true
    }
  }, [mode, code])

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <TabiGlyph className="pointer-events-none absolute -right-24 top-10 h-80 w-80 text-fg opacity-[0.04]" aria-hidden />
      <Link to="/" className="mb-10 flex items-center gap-3">
        <Logo size={38} />
        <span className="display text-2xl font-semibold">Tabi</span>
      </Link>

      {state.step === 'working' && (
        <div className="flex items-center gap-3 text-muted" role="status">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-surface3 border-t-accent" /> Checking your link…
        </div>
      )}

      {state.step === 'done' && (
        <section>
          <Icon name="check" className="mb-4 h-10 w-10 text-ok" />
          <h1 className="display text-4xl">{state.title}</h1>
          <p className="mt-3 text-muted">{state.text}</p>
          <Link to={back} className="btn btn-primary mt-8 min-h-13 w-full text-base">
            Open Tabi
          </Link>
        </section>
      )}

      {state.step === 'failed' && (
        <section>
          <h1 className="display text-4xl">That link did not work</h1>
          <p className="mt-3 text-muted">{state.text}</p>
          <Link to="/" className="btn btn-primary mt-8 min-h-13 w-full text-base">
            Back to sign in
          </Link>
        </section>
      )}

      {state.step === 'password' && <NewPassword email={state.email} code={code} onDone={() => setState({ step: 'done', title: 'Password changed', text: `You can now sign in as ${state.email} with your new password.` })} />}
    </main>
  )
}

function NewPassword({ email, code, onDone }: { email: string; code: string; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const short = password.length > 0 && password.length < 6

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password.length < 6) return setError('Use at least 6 characters.')
    setBusy(true)
    setError('')
    try {
      await confirmPasswordReset(auth, code, password)
      onDone()
    } catch (err) {
      const c = (err as { code?: string }).code
      setError(c === 'auth/weak-password' ? 'Pick a longer password, at least 6 characters.' : expired)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="display text-4xl">Choose a new password</h1>
      <p className="text-muted">For {email}</p>
      <div className="relative">
        <input
          className="input min-h-13 pr-16"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          autoFocus
          minLength={6}
          maxLength={4096}
          placeholder="New password (6 or more characters)"
          aria-invalid={short}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="button" className="absolute inset-y-0 right-0 px-4 text-sm text-muted" aria-pressed={show} onClick={() => setShow(!show)}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {(error || short) && <p className="text-sm text-accent">{error || 'Use at least 6 characters.'}</p>}
      <button className="btn btn-primary min-h-13 text-base" type="submit" disabled={busy || password.length < 6}>
        {busy ? 'Saving…' : 'Save new password'}
      </button>
    </form>
  )
}
