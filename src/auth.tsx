import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  sendEmailVerification,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'
import { appUrl } from './config'
import { DEMO_UID, isDemo } from './lib/demo'

interface AuthState {
  user: User | null
  ready: boolean
  error: string
  signInGoogle: () => Promise<void>
  signInDemo: () => Promise<void>
  // a sign-in link was opened where the email is not known, so the person confirms it
  pendingLink: string
  finishLink: (email: string) => Promise<void>
  sendLink: (email: string) => Promise<void>
  signUp: (email: string, password: string, name: string) => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState>(null!)

export const useAuth = () => useContext(Ctx)

export const displayName = (u: User) => u.displayName || u.email?.split('@')[0] || (u.isAnonymous ? 'Guest' : 'Someone')

// The demo guest never signs in, so nothing it does is tied to an account.
const GUEST = { uid: DEMO_UID, displayName: 'You', email: null, emailVerified: false, isAnonymous: true, providerData: [], getIdToken: async () => '' } as unknown as User

const EMAIL_KEY = 'tabi:email'
let handledLink = ''

const friendly = (e: unknown) => {
  const code = (e as { code?: string }).code
  switch (code) {
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'That sign-in link was already used or has expired. Mail apps sometimes open links automatically. Request a new link, or use a password instead.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password.'
    case 'auth/email-already-in-use':
      return 'That email already has an account. Sign in instead.'
    case 'auth/weak-password':
      return 'Pick a password with at least 6 characters.'
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This sign-in method is not enabled in Firebase yet.'
    default:
      return (e as Error).message
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [pendingLink, setPendingLink] = useState('')

  const finish = async (email: string, href: string) => {
    setError('')
    try {
      await signInWithEmailLink(auth, email, href)
      setPendingLink('')
      try {
        localStorage.removeItem(EMAIL_KEY)
      } catch {
        // storage unavailable
      }
    } catch (e) {
      if (!auth.currentUser) setError(friendly(e))
      throw e
    }
  }
  const finishLink = (email: string) => finish(email, pendingLink)

  useEffect(() => {
    const href = window.location.href
    if (handledLink !== href && isSignInWithEmailLink(auth, href)) {
      handledLink = href
      // strip the one-time code straight away so a re-render or reload cannot submit it twice
      window.history.replaceState(null, '', window.location.pathname)
      let email: string | null = null
      try {
        email = localStorage.getItem(EMAIL_KEY)
      } catch {
        // storage unavailable: ask for the email instead
      }
      // opened on another device or browser: the sign-in screen asks for the email
      if (email) finish(email, href).catch(() => {})
      else setPendingLink(href)
    }
    return onAuthStateChanged(auth, (u) => {
      if (isDemo()) return
      setUser(u)
      setReady(true)
      document.documentElement.toggleAttribute('data-guest', Boolean(u?.isAnonymous))
      if (u && !u.isAnonymous) {
        import('./lib/profile').then((m) => m.saveProfile(u.uid, displayName(u), u.email ?? '')).catch(() => {})
      }
    })
  }, [])

  const signInGoogle = async () => {
    setError('')
    const provider = new GoogleAuthProvider()
    try {
      await signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked') await signInWithRedirect(auth, provider)
      else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError(friendly(e))
    }
  }

  const sendLink = async (email: string) => {
    setError('')
    try {
      // always come back to the main address, so www and bare domains do not split the saved email
      await sendSignInLinkToEmail(auth, email, { url: `${appUrl.replace(/\/$/, '')}${window.location.pathname}`, handleCodeInApp: true })
      localStorage.setItem(EMAIL_KEY, email)
    } catch (e) {
      setError(friendly(e))
      throw e
    }
  }

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(friendly(e))
      throw e
    }
  }

  const signUp = (email: string, password: string, name: string) =>
    run(async () => {
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      if (name) await updateProfile(cred.user, { displayName: name })
      await sendEmailVerification(cred.user).catch(() => {})
      setUser({ ...cred.user, displayName: name || cred.user.displayName } as User)
    })
  const signInDemo = () =>
    run(async () => {
      const { startDemo } = await import('./store')
      await startDemo()
      document.documentElement.toggleAttribute('data-guest', true)
      setUser(GUEST)
    })
  // leaving the demo reloads the page, which drops everything it held
  const signOut = () => (isDemo() ? Promise.resolve(window.location.assign('/')) : fbSignOut(auth))
  const signIn = (email: string, password: string) => run(() => signInWithEmailAndPassword(auth, email, password))
  const resetPassword = (email: string) => run(() => sendPasswordResetEmail(auth, email))

  return (
    <Ctx.Provider value={{ user, ready, error, pendingLink, finishLink, signInGoogle, signInDemo, sendLink, signUp, signIn, resetPassword, signOut }}>
      {children}
    </Ctx.Provider>
  )
}
