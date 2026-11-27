// Asks Firestore whether the caller belongs to a trip, using the caller's own token, so the same security rules that guard
// the app decide. Remembered for ten minutes because a busy upload asks many times.
import { SignJWT, jwtVerify } from 'jose'
import { serverSecret } from './settings.js'

const memo = new Map<string, number>()

// Proof that a membership check passed, signed with a key only the server has, so the next requests (from any server instance)
// can skip asking Firestore. It names the person and the trip and lasts half an hour.
const passKey = () => new TextEncoder().encode(`tabi-pass:${serverSecret()}`)
export const signPass = (uid: string, tripId: string) =>
  new SignJWT({ uid, tripId }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('30m').sign(passKey())
export async function passIsGood(request: Request, uid: string, tripId: string) {
  const token = request.headers.get('x-tabi-pass')
  if (!token) return false
  try {
    const { payload } = await jwtVerify(token, passKey(), { algorithms: ['HS256'] })
    return payload.uid === uid && payload.tripId === tripId
  } catch {
    return false
  }
}

export const bearer = (request: Request) => (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '')
export const projectId = () => process.env.FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID

const asking = new Map<string, Promise<boolean>>()

// true or false when Firestore gave a clear answer; throws when it could not answer (busy, quota, network), so a busy moment
// is never reported to the person as "not a member".
export async function isMember(request: Request, uid: string, tripId: string) {
  const key = `${uid}/${tripId}`
  if ((memo.get(key) ?? 0) > Date.now()) return true
  // one lookup at a time per person and trip, however many files ask together
  const pending = asking.get(key)
  if (pending) return pending
  const lookup = (async () => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/trips/${tripId}?mask.fieldPaths=memberIds`, { headers: { authorization: `Bearer ${bearer(request)}` } }).catch(() => null)
      if (res?.ok) {
        const doc = (await res.json()) as { fields?: { memberIds?: { arrayValue?: { values?: { stringValue?: string }[] } } } }
        const ok = (doc.fields?.memberIds?.arrayValue?.values ?? []).some((v) => v.stringValue === uid)
        if (ok) memo.set(key, Date.now() + 10 * 60_000)
        return ok
      }
      if (res && (res.status === 401 || res.status === 403 || res.status === 404)) return false
      if (attempt >= 2) {
        console.error(`membership lookup failed: Firestore answered ${res?.status ?? 'nothing'}`)
        throw new Error(String(res?.status ?? 0))
      }
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt))
    }
  })()
  asking.set(key, lookup)
  try {
    return await lookup
  } finally {
    asking.delete(key)
  }
}

// One Firestore REST document, read as the caller (so rules apply), flattened to plain values.
export async function readDoc(request: Request, path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents/${path}`, { headers: { authorization: `Bearer ${bearer(request)}` } })
  if (!res.ok) return null
  const doc = (await res.json()) as { fields?: Record<string, Record<string, string>> }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? Number(v.doubleValue) : 'booleanValue' in v ? v.booleanValue : undefined
  }
  return out
}
