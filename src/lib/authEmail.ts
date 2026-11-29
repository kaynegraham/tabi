import { sendEmailVerification, sendPasswordResetEmail, sendSignInLinkToEmail, type User } from 'firebase/auth'
import { auth } from '../firebase'
import { appUrl } from '../config'
import { apiFetch } from './api'

type Kind = 'verify' | 'reset' | 'signin'

// Asks the server to send Tabi's own email. Returns false when this copy is not set up for that (no Resend key), or the
// server could not send it, so the caller can let Firebase send its plain version instead.
async function viaTabi(kind: Kind, email?: string): Promise<boolean> {
  let res: Response
  try {
    res = await apiFetch('/api/auth-email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, email, path: window.location.pathname }),
    })
  } catch {
    return false
  }
  if (res.ok) return true
  if (res.status === 429) throw Object.assign(new Error('Too many emails. Wait a little, then try again.'), { code: 'auth/too-many-requests' })
  if (res.status === 400) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'That email address does not look right.')
  return false
}

const back = () => `${appUrl.replace(/\/$/, '')}${window.location.pathname}`

export async function sendVerification(user: User) {
  if (await viaTabi('verify')) return
  await sendEmailVerification(user, { url: back() })
}

export async function sendReset(email: string) {
  if (await viaTabi('reset', email)) return
  await sendPasswordResetEmail(auth, email, { url: back() })
}

export async function sendSignInLink(email: string) {
  if (await viaTabi('signin', email)) return
  await sendSignInLinkToEmail(auth, email, { url: back(), handleCodeInApp: true })
}
