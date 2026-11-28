import { auth } from '../firebase'
import { isDemo } from './demo'

// Calls one of our own /api functions as the signed-in user. The demo never calls the server.
export async function apiFetch(path: string, init: RequestInit = {}) {
  if (isDemo()) return Response.json({ error: 'Not available in the demo' }, { status: 403 })
  const token = await auth.currentUser?.getIdToken().catch(() => undefined)
  return fetch(path, { ...init, headers: { ...init.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } })
}
