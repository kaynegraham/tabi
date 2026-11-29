// npm run setup: walks through connecting a Firebase project, writes .env, and publishes the security rules.
// Run it once on your own computer. The same .env works for `npm run dev`, Docker and (pasted in) Vercel.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const rl = createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY })
// The line iterator buffers, so pasted blocks and piped answers are never lost between questions.
const lines = rl[Symbol.asyncIterator]()
const readLine = async (prompt) => {
  stdout.write(prompt)
  const r = await lines.next()
  if (r.done) {
    console.error('\nSetup stopped before it finished. Run npm run setup again.')
    process.exit(1)
  }
  return r.value
}
const bold = (s) => `\x1b[1m${s}\x1b[0m`
const dim = (s) => `\x1b[2m${s}\x1b[0m`
const ask = async (q, fallback = '') => (await readLine(`${q}${fallback ? dim(` (${fallback})`) : ''}: `)).trim() || fallback
const step = (n, title, lines) => {
  console.log(`\n${bold(`${n}. ${title}`)}`)
  for (const l of lines) console.log(`   ${l}`)
}

console.log(`\n${bold('Tabi setup')}\nThis connects Tabi to your own Firebase project. It takes about ten minutes, and the free Spark plan is enough.`)

step(1, 'Create a Firebase project', [
  'Open https://console.firebase.google.com and choose "Create a project". Google Analytics is not needed.',
])
step(2, 'Turn on sign-in', [
  'Build > Authentication > Get started.',
  'Sign-in method: enable Email/Password, and Google if you want it.',
  'Settings > Authorized domains: add the domain you will host Tabi on (localhost is already there).',
])
step(3, 'Create the database', ['Build > Firestore Database > Create database. Pick a location near you and start in production mode.'])
step(4, 'Register the web app', [
  'Project settings (the gear) > General > Your apps > the </> (Web) button. Any nickname, no Hosting.',
  'Firebase shows a firebaseConfig block. Copy it, from "const firebaseConfig = {" down to the closing "};".',
])

console.log(`\nPaste the firebaseConfig block. Tabi stops reading at its closing brace, so there is nothing else to press:`)
// Reads until the braces balance, so one paste is enough. A pasted line arrives whole, so editing keys cannot eat it.
let snippet = ''
let depth = 0
let opened = false
for (;;) {
  const line = await readLine('')
  snippet += line + '\n'
  for (const ch of line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '')) {
    if (ch === '{') {
      depth++
      opened = true
    } else if (ch === '}') depth--
  }
  // also finish on an empty line, for anyone who pastes only the inside of the block
  if ((opened && depth <= 0) || (!line.trim() && /apiKey/.test(snippet))) break
}
const pick = (key) => snippet.match(new RegExp(`${key}\\s*:\\s*["'\`]([^"'\`]+)["'\`]`))?.[1] ?? ''
const web = { apiKey: pick('apiKey'), authDomain: pick('authDomain'), projectId: pick('projectId'), appId: pick('appId') }
if (!web.apiKey || !web.projectId) {
  console.error('\nThat did not look like a firebaseConfig block (no apiKey or projectId found). Run npm run setup again.')
  process.exit(1)
}
console.log(`Found project ${bold(web.projectId)}.`)

step(5, 'Download a service account key', [
  'Project settings > Service accounts > Generate new private key. A .json file downloads.',
  'The server uses it to publish the security rules and to keep plugin keys you save at /config where browsers cannot read them.',
  dim('Keep the file private. Do not commit it. This script stores it in .env, which git ignores.'),
])
let account
for (;;) {
  const path = (await ask('Path to the downloaded .json file')).replace(/^['"]|['"]$/g, '')
  try {
    account = JSON.parse(readFileSync(path, 'utf8'))
    if (!account.private_key || !account.client_email) throw new Error('not a service account key')
    if (account.project_id !== web.projectId) {
      console.log(`That key is for ${account.project_id}, but the web app is ${web.projectId}. Download the key from the same project.`)
      continue
    }
    break
  } catch (e) {
    console.log(`Could not use that file: ${e.message}`)
  }
}

step(6, 'Who runs this copy', ['Admins can switch on plugins (AI, flight status, photo storage and more) at /config.'])
const admins = await ask('Admin email addresses, comma separated (the ones you will sign in with)')
const appUrl = (await ask('The address this copy will live at', 'http://localhost:3000')).replace(/\/$/, '')
const operator = await ask('Your name or organisation, shown on the privacy page (optional)')
const contact = await ask('Contact email shown on the privacy page (optional)')

const env = {
  FIREBASE_API_KEY: web.apiKey,
  FIREBASE_AUTH_DOMAIN: web.authDomain,
  FIREBASE_PROJECT_ID: web.projectId,
  FIREBASE_APP_ID: web.appId,
  FIREBASE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(account)).toString('base64'),
  ADMIN_EMAILS: admins,
  APP_URL: appUrl,
  OPERATOR_NAME: operator,
  CONTACT_EMAIL: contact,
}
const body = `# Written by npm run setup. Plugin keys can also go here; see .env.example.\n${Object.entries(env)
  .map(([k, v]) => `${k}=${v}`)
  .join('\n')}\n`

if (existsSync('.env')) {
  const replace = (await ask('A .env file already exists. Replace it? A copy is kept as .env.backup', 'yes')).toLowerCase()
  if (!replace.startsWith('y')) {
    console.log('\nLeft .env alone. Here is what would have been written:\n')
    console.log(body.replace(/FIREBASE_SERVICE_ACCOUNT=.*/, 'FIREBASE_SERVICE_ACCOUNT=<hidden>'))
    process.exit(0)
  }
  copyFileSync('.env', '.env.backup')
}
writeFileSync('.env', body, { mode: 0o600 })
console.log(`\nWrote ${bold('.env')}.`)

step(7, 'Publish the security rules', ['These decide who can read and change each trip.'])
const rules = spawnSync(process.execPath, ['scripts/deploy-rules.mjs'], { stdio: 'inherit', env: { ...process.env, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(account) } })
if (rules.status !== 0) {
  console.log(`\nThe rules were not published. You can paste firestore.rules into Firestore Database > Rules > Publish instead.`)
}

rl.close()
console.log(`\n${bold('Done.')} Start Tabi one of these ways:

  ${bold('Docker')}         docker compose up -d --build      then open ${appUrl}
  ${bold('Node')}           npm run build && npm run build:server && npm start
  ${bold('Development')}    npm run dev

  ${bold('Vercel')}         add each line of .env as an environment variable in the project settings.

Then sign in with an admin email and open ${appUrl}/config to switch on any plugins.
`)
