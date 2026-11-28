// Publishes firestore.rules to the live project through Firebase's rules API, using the service account.
// It does not use the firebase CLI, which first asks Google whether the Firestore API is enabled, a permission a
// service account used for backups often lacks. Prints what differs from the rules that are live before changing anything.
//
//   node scripts/deploy-rules.mjs --dry-run    compile the rules and show what would change, publish nothing
//   node scripts/deploy-rules.mjs              publish
//
// Needs FIREBASE_SERVICE_ACCOUNT (JSON). The account needs to be allowed to create rulesets and update the release
// (the "Firebase Rules Admin" role). If it is refused, publish by hand: Firebase console, Firestore, Rules, paste, Publish.
import { readFileSync } from 'node:fs'

const dry = process.argv.includes('--dry-run')
const base = process.env.RULES_API ?? 'https://firebaserules.googleapis.com/v1'
const fail = (m) => {
  console.error(`\n${m}\n`)
  process.exit(1)
}

let sa
try {
  let raw = (process.env.FIREBASE_SERVICE_ACCOUNT ?? '').trim()
  if (!raw && process.env.FIREBASE_SERVICE_ACCOUNT_FILE) raw = readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8')
  sa = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
} catch {
  if (!process.env.RULES_TOKEN) fail('FIREBASE_SERVICE_ACCOUNT is not set to the service account JSON.')
}
const project = process.env.RULES_PROJECT ?? sa?.project_id
if (!project) fail('Could not tell which Firebase project to publish to.')

const token =
  process.env.RULES_TOKEN ??
  (await (async () => {
    const { GoogleAuth } = await import('google-auth-library')
    return new GoogleAuth({ credentials: sa, scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getAccessToken()
  })())

async function api(method, path, body) {
  const res = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const e = new Error(data?.error?.message ?? `Firebase answered ${res.status}`)
    e.status = res.status
    e.details = data?.error?.details
    throw e
  }
  return data
}

const content = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
const releaseName = `projects/${project}/releases/cloud.firestore`
console.log(`Project: ${project}`)

try {
  // what is live now
  let live = ''
  let hasRelease = true
  try {
    const rel = await api('GET', `/${releaseName}`)
    live = (await api('GET', `/${rel.rulesetName}`)).source?.files?.map((f) => f.content).join('\n') ?? ''
  } catch (e) {
    if (e.status !== 404) throw e
    hasRelease = false
  }

  const lines = (s) => s.split('\n').map((l) => l.trimEnd())
  const was = lines(live)
  const now = lines(content)
  // lines in `from` that `to` does not have (as a multiset, so a line repeated three times and kept twice counts once)
  const missing = (from, to) => {
    const left = new Map()
    for (const l of to) left.set(l, (left.get(l) ?? 0) + 1)
    return from.filter((l) => l.trim() && ((left.get(l) ?? 0) > 0 ? (left.set(l, left.get(l) - 1), false) : true))
  }
  const removed = missing(was, now)
  const added = missing(now, was)
  console.log(hasRelease ? `Live rules: ${was.length} lines. New rules: ${now.length} lines. ${added.length} line(s) added, ${removed.length} removed.` : 'There are no rules published yet.')
  if (removed.length) console.log(`Lines in the live rules that the new file does not have:\n${removed.slice(0, 15).map((l) => `  - ${l.trim()}`).join('\n')}${removed.length > 15 ? `\n  ...and ${removed.length - 15} more` : ''}`)
  if (added.length) console.log(`Lines being added:\n${added.slice(0, 8).map((l) => `  + ${l.trim()}`).join('\n')}${added.length > 8 ? `\n  ...and ${added.length - 8} more` : ''}`)

  // compile: a mistake in the rules is reported here, before anything is live
  const ruleset = await api('POST', `/projects/${project}/rulesets`, { source: { files: [{ name: 'firestore.rules', content }] } })
  console.log('The rules compile.')
  if (dry) {
    console.log('Dry run: nothing was published.')
    process.exit(0)
  }

  if (hasRelease) await api('PATCH', `/${releaseName}`, { release: { name: releaseName, rulesetName: ruleset.name } })
  else await api('POST', `/projects/${project}/releases`, { name: releaseName, rulesetName: ruleset.name })
  console.log(`Published. The new rules are live (${ruleset.name}).`)
} catch (e) {
  if (e.status === 403) fail(`Firebase refused: ${e.message}\nThe service account is not allowed to publish rules. In Google Cloud, IAM, give it the "Firebase Rules Admin" role, or publish by hand: Firebase console, Firestore Database, Rules, paste firestore.rules, Publish.`)
  if (e.status === 400) fail(`The rules did not compile, so nothing was changed:\n${e.message}${e.details ? `\n${JSON.stringify(e.details)}` : ''}`)
  fail(`Could not publish the rules: ${e.message}`)
}
