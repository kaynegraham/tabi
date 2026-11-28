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
  signInAnonymously,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'

interface AuthState {
  user: User | null
  ready: boolean
  error: string
  signInGoogle: () => Promise<void>
  signInDemo: () => Promise<void>
  sendLink: (email: string) => Promise<void>
  signUp: (email: string, password: string, name: string) => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  resetPassword: (email: string) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState>(null!)

export const useAuth = () => useContext(Ctx)

export const displayName = (u: User) => u.displayName || u.email?.split('@')[0] || (u.isAnonymous ? 'Guest' : 'Someone')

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

  useEffect(() => {
    const href = window.location.href
    if (handledLink !== href && isSignInWithEmailLink(auth, href)) {
      handledLink = href
      const email = localStorage.getItem(EMAIL_KEY) || window.prompt('Confirm your email to finish signing in')
      // strip the one-time code straight away so a re-render or reload cannot submit it twice
      window.history.replaceState(null, '', window.location.pathname)
      if (email) {
        signInWithEmailLink(auth, email, href)
          .then(() => localStorage.removeItem(EMAIL_KEY))
          .catch((e) => {
            if (!auth.currentUser) setError(friendly(e))
          })
      }
    }
    return onAuthStateChanged(auth, (u) => {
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
      await sendSignInLinkToEmail(auth, email, { url: window.location.href.split('?')[0], handleCodeInApp: true })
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
  const signInDemo = () => run(() => signInAnonymously(auth))
  const signIn = (email: string, password: string) => run(() => signInWithEmailAndPassword(auth, email, password))
  const resetPassword = (email: string) => run(() => sendPasswordResetEmail(auth, email))

  return (
    <Ctx.Provider value={{ user, ready, error, signInGoogle, signInDemo, sendLink, signUp, signIn, resetPassword, signOut: () => fbSignOut(auth) }}>
      {children}
    </Ctx.Provider>
  )
}
