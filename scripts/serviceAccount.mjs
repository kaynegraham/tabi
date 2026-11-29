// Reads the Firebase service account for the maintenance scripts. A bad value is reported without echoing any of it,
// because these scripts run in GitHub Actions and Node's JSON errors can quote the text they failed on.
import { readFileSync } from 'node:fs'

export function readServiceAccount({ required = true } = {}) {
  let raw = (process.env.FIREBASE_SERVICE_ACCOUNT ?? '').trim()
  if (!raw && process.env.FIREBASE_SERVICE_ACCOUNT_FILE) {
    try {
      raw = readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8').trim()
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_FILE could not be read.')
    }
  }
  if (!raw) {
    if (required) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.')
    return null
  }
  let account
  try {
    account = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid service account JSON (or base64 of it).')
  }
  if (!account?.project_id || !account?.client_email || !account?.private_key) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing project_id, client_email or private_key.')
  return account
}

// "tabi-…9570e": enough to tell which project a log is about without printing the full id
export const maskProject = (id) => (typeof id === 'string' && id.length > 10 ? `${id.slice(0, 5)}…${id.slice(-5)}` : 'the project')

// The message only, never the whole error object, which can carry request details
export const failQuietly = (e) => {
  console.error(e instanceof Error ? e.message : 'Something went wrong.')
  process.exit(1)
}
