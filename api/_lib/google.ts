// Server-side Firestore access with the service account, through the REST API, so the server needs no firebase-admin.
// Only used for the settings collection, which the security rules keep away from every browser.
import { readFileSync } from 'node:fs'
import { SignJWT, importPKCS8 } from 'jose'

interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
}

let account: ServiceAccount | null | undefined
export function serviceAccount(): ServiceAccount | null {
  if (account !== undefined) return account
  account = null
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
  const file = process.env.FIREBASE_SERVICE_ACCOUNT_FILE
  if (!raw && file) raw = readFileSync(file, 'utf8')
  if (!raw) return null
  try {
    // accepted as JSON, or base64 JSON for hosts that mangle newlines
    const parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) as ServiceAccount
    if (parsed.client_email && parsed.private_key && parsed.project_id) account = parsed
  } catch {
    console.error('FIREBASE_SERVICE_ACCOUNT is set but is not valid JSON')
  }
  return account
}

let token: { value: string; until: number } | null = null
export async function accessToken(): Promise<string> {
  if (token && token.until > Date.now() + 60_000) return token.value
  const sa = serviceAccount()
  if (!sa) throw new Error('no service account')
  const now = Math.floor(Date.now() / 1000)
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(await importPKCS8(sa.private_key, 'RS256'))
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  if (!res.ok) throw new Error(`Google refused the service account (${res.status})`)
  const body = (await res.json()) as { access_token: string; expires_in: number }
  token = { value: body.access_token, until: Date.now() + body.expires_in * 1000 }
  return token.value
}

// FIRESTORE_EMULATOR_HOST points the server at the emulator in development and tests.
function base() {
  const project = serviceAccount()?.project_id ?? process.env.FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID
  const host = process.env.FIRESTORE_EMULATOR_HOST
  return `${host ? `http://${host}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`
}

async function headers() {
  return { authorization: `Bearer ${process.env.FIRESTORE_EMULATOR_HOST ? 'owner' : await accessToken()}`, 'content-type': 'application/json' }
}

type Value = { stringValue?: string; booleanValue?: boolean; integerValue?: string; doubleValue?: number; nullValue?: null; mapValue?: { fields?: Record<string, Value> } }

function decode(v: Value): unknown {
  if ('stringValue' in v) return v.stringValue
  if ('booleanValue' in v) return v.booleanValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue?.fields ?? {}).map(([k, x]) => [k, decode(x)]))
  return null
}

function encode(v: unknown): Value {
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (v && typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])) } }
  return { nullValue: null }
}

export const canUseAdmin = () => Boolean(serviceAccount() || process.env.FIRESTORE_EMULATOR_HOST)

export async function readAdminDoc(path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${base()}/${path}`, { headers: await headers() })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Firestore answered ${res.status}`)
  const doc = (await res.json()) as { fields?: Record<string, Value> }
  return decode({ mapValue: { fields: doc.fields ?? {} } }) as Record<string, unknown>
}

// Sets (or, with null, removes) the given dotted field paths and leaves the rest of the document alone.
export async function patchAdminDoc(path: string, changes: Record<string, unknown>) {
  const set: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) continue
    const parts = k.split('.')
    let at = set
    for (const p of parts.slice(0, -1)) at = (at[p] ??= {}) as Record<string, unknown>
    at[parts[parts.length - 1]] = v
  }
  const mask = Object.keys(changes).map((k) => `updateMask.fieldPaths=${k.split('.').map(encodeURIComponent).join('.')}`).join('&')
  const res = await fetch(`${base()}/${path}?${mask}`, { method: 'PATCH', headers: await headers(), body: JSON.stringify({ fields: (encode(set).mapValue?.fields) ?? {} }) })
  if (!res.ok) throw new Error(`Firestore answered ${res.status}`)
}

// Adds one to a counter field and returns the new value, atomically on the server.
export async function incrementAdminField(path: string, field: string): Promise<number> {
  const docs = base()
  const name = `${docs.replace(/^https?:\/\/[^/]+\/v1\//, '')}/${path}`
  const res = await fetch(`${docs}:commit`, {
    method: 'POST',
    headers: await headers(),
    body: JSON.stringify({ writes: [{ transform: { document: name, fieldTransforms: [{ fieldPath: field, increment: { integerValue: '1' } }] } }] }),
  })
  if (!res.ok) throw new Error(`Firestore answered ${res.status}`)
  const body = (await res.json()) as { writeResults?: { transformResults?: { integerValue?: string }[] }[] }
  return Number(body.writeResults?.[0]?.transformResults?.[0]?.integerValue ?? 0)
}
