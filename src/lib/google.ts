import { googleClientId } from '../config'

// Shared Google sign-in for the features that talk to a person's own Google account (Calendar, Drive).
// Each scope gets its own short-lived access token, asked for in a popup the first time and kept in memory.
interface TokenResponse {
  access_token: string
  expires_in: string
  error?: string
  error_description?: string
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(config: {
            client_id: string
            scope: string
            callback: (r: TokenResponse) => void
            error_callback: (e: { type: string }) => void
          }): { requestAccessToken(): void }
        }
      }
    }
  }
}

export const googleConfigured = Boolean(googleClientId)

let gis: Promise<void> | undefined
const loadGis = () =>
  (gis ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = () => resolve()
    s.onerror = () => {
      gis = undefined
      reject(new Error('Could not load Google sign-in. Check your connection.'))
    }
    document.head.appendChild(s)
  }))

const tokens = new Map<string, { value: string; expires: number }>()

// True while Google's one-hour access is still good, so work can run without asking the user.
export const hasToken = (scope: string) => {
  const t = tokens.get(scope)
  return Boolean(t && t.expires > Date.now() + 60_000)
}

export const dropToken = (scope: string) => void tokens.delete(scope)

export async function googleToken(scope: string): Promise<string> {
  const have = tokens.get(scope)
  if (have && have.expires > Date.now() + 60_000) return have.value
  await loadGis()
  return new Promise((resolve, reject) => {
    window
      .google!.accounts.oauth2.initTokenClient({
        client_id: googleClientId!,
        scope,
        callback: (r) => {
          if (r.error) return reject(new Error(r.error_description || r.error))
          tokens.set(scope, { value: r.access_token, expires: Date.now() + Number(r.expires_in) * 1000 })
          resolve(r.access_token)
        },
        error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Google sign-in was closed.' : `Google sign-in failed (${e.type}).`)),
      })
      .requestAccessToken()
  })
}
