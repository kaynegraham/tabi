import { auth } from '../firebase'

// Calls one of our own /api functions as the signed-in user.
export async function apiFetch(path: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken().catch(() => undefined)
  return fetch(path, { ...init, headers: { ...init.headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } })
}
