import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth'
import Icon, { type IconName } from '../components/Icon'
import Logo, { TabiGlyph } from '../components/Logo'
import { Link } from 'react-router-dom'
import Season from '../components/Season'
import { demoAllowSignIn, demoButton, demoMode, repoUrl, emailLink } from '../config'

const features: { icon: IconName; title: string; text: string }[] = [
  { icon: 'ideas', title: 'One shared pool of ideas', text: 'Drop in anything you might do, the moment you spot it. Works with no signal.' },
  { icon: 'calendar', title: 'Decide the days later', text: 'Drag ideas into days when the plan comes together. Reorder, move, tick off.' },
  { icon: 'sun', title: 'A today view for the street', text: 'Day X of Y, what is on, and what is nearby that you have not scheduled.' },
]

const Google = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
)

export default function Login() {
  const { signInGoogle, signInDemo, sendLink, signUp, signIn, resetPassword, error, pendingLink, finishLink } = useAuth()
  const [confirmEmail, setConfirmEmail] = useState('')
  const [showSignIn, setShowSignIn] = useState(!demoMode)
  const [mode, setMode] = useState<'password' | 'link'>('password')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  // the demo has its own flag, so signing in never makes the demo button say it is opening
  const [opening, setOpening] = useState(false)
  const openDemo = async () => {
    setOpening(true)
    await signInDemo().catch(() => {})
    setOpening(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setNote('')
    try {
      if (mode === 'link') {
        await sendLink(email.trim())
        setNote('Check your inbox for the sign-in link and open it in this same browser. If it says the link was already used, your mail app opened it first: use a password instead.')
      } else if (creating) await signUp(email.trim(), password, name.trim())
      else await signIn(email.trim(), password)
    } catch {
      // error is shown from context
    }
    setBusy(false)
  }

  const forgot = async () => {
    if (!email) return setNote('Type your email first, then tap Forgot password.')
    try {
      await resetPassword(email.trim())
      setNote('Password reset email sent.')
    } catch {
      // error is shown from context
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line lg:flex lg:flex-col lg:justify-between lg:p-14">
        <TabiGlyph className="pointer-events-none absolute -right-16 -bottom-20 h-[30rem] w-[30rem] text-fg/[0.05]" />
        <div className="relative flex items-center gap-3">
          <Logo size={44} />
          <span className="display text-3xl font-semibold">Tabi</span>
        </div>
        <div className="relative max-w-xl">
          <h1 className="display text-5xl leading-[1.08] font-semibold xl:text-6xl">
            Plan the trip together.
            <br />
            <span className="text-accent">Decide the days later.</span>
          </h1>
          <ul className="mt-12 flex flex-col gap-6">
            {features.map((f) => (
              <li key={f.title} className="flex gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface text-accent">
                  <Icon name={f.icon} />
                </span>
                <div>
                  <div className="font-semibold">{f.title}</div>
                  <div className="text-muted">{f.text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-muted">Free. No ads. Built for trips with mates.</p>
      </aside>

      <main className="relative flex min-h-dvh flex-col justify-center px-6 py-10 pt-[calc(2.5rem+env(safe-area-inset-top))]">
        <div className="relative mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <div className="flex items-end gap-4">
              <TabiGlyph className="h-28 w-28 shrink-0 text-fg" />
              <span className="pb-1">
                <h1 className="display text-5xl leading-none">Tabi</h1>
                <span className="kicker mt-2 block">a journey, planned together</span>
              </span>
            </div>
            <p className="mt-8 text-lg leading-snug text-muted">Collect ideas with your friends now. Decide the days later. Use it on the street, even offline.</p>
          </div>
          <div className="mb-8 hidden lg:block">
            <h2 className="display text-4xl font-semibold">{creating && mode === 'password' ? 'Create account' : 'Welcome'}</h2>
            <p className="mt-2 text-muted">Sign in to start planning.</p>
          </div>

          {pendingLink && (
            <form
              className="mb-10 flex flex-col gap-3 border-y border-line py-6"
              onSubmit={async (e) => {
                e.preventDefault()
                setBusy(true)
                await finishLink(confirmEmail.trim()).catch(() => {})
                setBusy(false)
              }}
            >
              <span className="kicker">Almost there</span>
              <h2 className="display text-3xl leading-tight">Confirm your email</h2>
              <p className="text-sm text-muted">This sign-in link was opened in a different browser or device, so type the email you asked for it with.</p>
              <label className="sr-only" htmlFor="confirm-email">
                Email
              </label>
              <input
                id="confirm-email"
                className="input"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                autoFocus
                placeholder="you@example.com"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
              />
              <button className="btn btn-primary min-h-12" type="submit" disabled={busy || !confirmEmail.trim()}>
                {busy ? 'Signing in…' : 'Finish signing in'}
              </button>
              {error && <p className="text-sm text-accent">{error}</p>}
            </form>
          )}

          {demoMode && (
            <div className="mb-8 flex flex-col gap-3">
              <button
                className="btn btn-white min-h-14 w-full text-base"
                disabled={busy || opening}
                onClick={openDemo}
              >
                {opening ? 'Opening the demo…' : 'Try the demo'}
              </button>
              <p className="text-sm text-muted">
                Play with three example trips, no sign-up. Nothing is saved: it all disappears when you leave. Tabi is free and open source:{' '}
                <a className="underline" href={`${repoUrl}#readme`} target="_blank" rel="noreferrer">
                  host your own copy
                </a>{' '}
                to plan real trips.
              </p>
              {error && !showSignIn && <p className="text-sm text-accent">{error}</p>}
              {demoAllowSignIn && !showSignIn && (
                <button className="self-start text-sm text-muted underline" onClick={() => setShowSignIn(true)}>
                  Sign in
                </button>
              )}
            </div>
          )}

          {showSignIn && (<>
          <button className="btn btn-white min-h-13 w-full text-base" onClick={signInGoogle}>
            <Google /> Continue with Google
          </button>

          <div className="my-6 flex items-center gap-3 text-xs tracking-widest text-muted uppercase">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>

          {emailLink && <div className="mb-4 grid grid-cols-2 rounded-2xl border border-line bg-surface p-1">
            {(['password', 'link'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`min-h-9 rounded-xl text-sm font-semibold transition ${mode === m ? 'bg-surface3 text-fg' : 'text-muted'}`}
                onClick={() => {
                  setMode(m)
                  setNote('')
                }}
              >
                {m === 'password' ? 'Password' : 'Email link'}
              </button>
            ))}
          </div>}

          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode === 'password' && creating && (
              <input className="input" autoComplete="name" maxLength={100} placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            <input
              className="input"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {mode === 'password' && (
              <div className="relative">
                <input
                  className="input pr-16"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={creating ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  maxLength={4096}
                  placeholder={creating ? 'Password (6 or more characters)' : 'Password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 px-4 text-sm text-muted"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            )}
            <button className="btn btn-primary min-h-13 text-base" type="submit" disabled={busy || opening}>
              {busy ? (mode === 'link' ? 'Sending…' : creating ? 'Creating your account…' : 'Signing in…') : mode === 'link' ? 'Email me a sign-in link' : creating ? 'Create account' : 'Sign in'}
            </button>
          </form>

          {mode === 'password' && (
            <div className="mt-4 flex items-center justify-between text-sm">
              {!demoMode ? (
                <button className="text-muted underline-offset-4 hover:underline" onClick={() => setCreating(!creating)}>
                  {creating ? 'I already have an account' : 'Create an account'}
                </button>
              ) : (
                <span />
              )}
              {!creating && (
                <button className="text-muted underline-offset-4 hover:underline" onClick={forgot}>
                  Forgot password?
                </button>
              )}
            </div>
          )}

          {note && (
            <div className="card mt-5 flex gap-3 p-4 text-sm">
              <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-ok" />
              <p>{note}</p>
            </div>
          )}
          {error && <p className="mt-4 text-sm text-accent">{error}</p>}
          {demoButton && (
            <button
              className="btn mt-6 w-full"
              disabled={busy || opening}
              onClick={openDemo}
            >
              {opening ? 'Opening the demo…' : 'Just looking? Try the demo'}
            </button>
          )}
          {demoButton && <p className="mt-2 text-center text-xs text-muted">No sign-up. Nothing is saved.</p>}
          </>)}
          <p className="mt-8 text-center text-xs text-muted">
            Free to use. By continuing you agree to the <Link className="underline" to="/terms">Terms</Link> and <Link className="underline" to="/privacy">Privacy</Link>.
          </p>
        </div>
      </main>
      <Season />
    </div>
  )
}
