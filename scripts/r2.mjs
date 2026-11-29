// Checks and prepares the R2 photo bucket.
//
//   node scripts/r2.mjs check <origin>       the one to run first: do the keys work, can it write, how much is stored, and will
//                                            browser uploads from <origin> be allowed. Says what is wrong and how to fix it.
//   node scripts/r2.mjs size                 how much is stored, in total and per trip
//   node scripts/r2.mjs orphans [--delete]   files in the bucket that no photo in the app points to (left by failed or cancelled
//                                            uploads), and unfinished uploads more than a day old. Lists them and what they cost;
//                                            --delete clears them. Needs FIREBASE_SERVICE_ACCOUNT too. Anything under a day old is left alone.
//   node scripts/r2.mjs setup <origin...> [--dry-run]
//                                            allow the app's address(es) to upload straight to the bucket (CORS), and clear
//                                            half-finished uploads after 3 days so they do not quietly use space.
//                                            Adds two rules and keeps every other rule on the bucket. --dry-run shows the plan only.
//                                            e.g.  node scripts/r2.mjs setup https://tabi.example.com http://localhost:5173
//
// Uses R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET. `setup` needs a token with admin rights on the bucket.
// Can be run from GitHub (Actions, "R2 bucket tools") with no local setup, using the repository's secrets.
import { AbortMultipartUploadCommand, DeleteObjectCommand, DeleteObjectsCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { GetBucketCorsCommand, GetBucketLifecycleConfigurationCommand, ListMultipartUploadsCommand, ListObjectsV2Command, PutBucketCorsCommand, PutBucketLifecycleConfigurationCommand, S3Client } from '@aws-sdk/client-s3'
import { readServiceAccount } from './serviceAccount.mjs'

try {
  process.loadEnvFile('.env')
} catch {
  // no .env file, the real environment is used
}

const need = (m) => {
  console.error(m)
  process.exit(1)
}
for (const k of ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']) if (!process.env[k]) need(`${k} is not set.`)
if (!process.env.R2_ACCOUNT_ID && !process.env.R2_ENDPOINT) need('R2_ACCOUNT_ID is not set.')

const Bucket = process.env.R2_BUCKET
const s3 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT ?? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
})
const gb = (n) => `${(n / 1e9).toFixed(2)} GB`


// What to paste into Cloudflare (R2, the bucket, Settings, CORS Policy) if this token is not allowed to change bucket settings.
const corsJson = (origins) => JSON.stringify([{ AllowedOrigins: origins, AllowedMethods: ['GET', 'PUT', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 86400 }], null, 2)

// A plain-English reason for the errors people actually hit.
function why(e) {
  const code = `${e?.name ?? ''} ${e?.Code ?? ''} ${e?.code ?? ''} ${e?.cause?.code ?? ''}`
  if (/NoSuchBucket/.test(code)) return `There is no bucket called "${Bucket}" in this Cloudflare account. Check R2_BUCKET, and R2_ACCOUNT_ID if the name is right.`
  if (/InvalidAccessKeyId/.test(code)) return 'Cloudflare does not recognise the access key ID. Check R2_ACCESS_KEY_ID.'
  if (/SignatureDoesNotMatch/.test(code)) return 'The secret access key does not match the key ID. Check R2_SECRET_ACCESS_KEY (it is shown only once, when the token is made).'
  if (/AccessDenied|Forbidden/.test(code) || e?.$metadata?.httpStatusCode === 403) return 'The keys are valid but are not allowed to do that on this bucket. In Cloudflare, give the API token "Object Read & Write" on this bucket (changing CORS rules needs admin rights on it).'
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT/.test(code)) return 'Could not reach Cloudflare. R2_ACCOUNT_ID is probably wrong (it is the long code in the S3 API address, before .r2.cloudflarestorage.com).'
  return e?.message ?? String(e)
}

// Does the browser get to upload? Asks the bucket the same question a browser asks before it uploads, from the site's address.
async function check(origin) {
  let bad = 0
  const ok = (m) => console.log(`  OK    ${m}`)
  const no = (m) => (bad++, console.log(`  FAIL  ${m}`))

  console.log('1. Keys and bucket')
  const key = `_tabi-check/${Date.now()}.txt`
  try {
    await s3.send(new ListObjectsV2Command({ Bucket, MaxKeys: 1 }))
    ok(`the keys work and the bucket "${Bucket}" is there`)
    await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: 'tabi check', ContentType: 'text/plain' }))
    await s3.send(new DeleteObjectCommand({ Bucket, Key: key }))
    ok('it can write and delete (a test file was written and removed straight away)')
  } catch (e) {
    no(why(e))
    console.log('\nStopping here, because nothing else can work until that is fixed.')
    process.exit(1)
  }

  console.log('\n2. What is stored')
  await size()

  console.log('\n3. Browser uploads')
  if (!origin) {
    console.log('  SKIP  no site address given. Run it again with your site address to test this part, e.g. https://tabi.example.com')
  } else {
    const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket, Key: key, ContentType: 'text/plain' }), { expiresIn: 300 })
    const pre = await fetch(url, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'PUT', 'access-control-request-headers': 'content-type' } }).catch((e) => e)
    const allow = pre.headers?.get('access-control-allow-origin')
    if (pre instanceof Error) no(`could not ask the bucket: ${pre.message}`)
    else if (allow === origin || allow === '*') ok(`the bucket allows uploads from ${origin}`)
    else {
      no(`the bucket would refuse uploads from ${origin}. Every upload in the app would fail with a CORS error.`)
      console.log(`        Fix: run this tool again with "setup" and ${origin}, or in Cloudflare open the bucket, Settings, CORS Policy and paste:\n${corsJson([origin]).replace(/^/gm, '        ')}`)
    }
    // the part ETags are needed to finish a big upload; without them the app asks the server instead, which still works
    const put = await fetch(url, { method: 'PUT', headers: { origin, 'content-type': 'text/plain' }, body: 'tabi check' }).catch(() => null)
    if (put?.ok && /etag/i.test(put.headers.get('access-control-expose-headers') ?? '')) ok('the browser can read upload receipts (ETag), the fastest path for big files')
    else if (put?.ok) console.log('  NOTE  upload receipts (ETag) are not exposed to the browser. Big uploads still work, just with an extra step per file. "setup" adds it.')
    await s3.send(new DeleteObjectCommand({ Bucket, Key: key })).catch(() => {})
  }

  console.log(bad ? `\n${bad} problem${bad === 1 ? '' : 's'} found.` : '\nAll good.')
  process.exit(bad ? 1 : 0)
}

async function size() {
  let token
  let bytes = 0
  let objects = 0
  const trips = new Map()
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken: token, MaxKeys: 1000 }))
    for (const o of r.Contents ?? []) {
      bytes += o.Size ?? 0
      objects++
      const t = /^trips\/([^/]+)\//.exec(o.Key)?.[1] ?? '(other)'
      const e = trips.get(t) ?? { bytes: 0, objects: 0 }
      e.bytes += o.Size ?? 0
      e.objects++
      trips.set(t, e)
    }
    token = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (token)

  console.log(`Bucket "${Bucket}": ${gb(bytes)} (${(bytes / 2 ** 30).toFixed(2)} GiB) in ${objects.toLocaleString()} objects`)
  for (const [t, e] of [...trips].sort((a, b) => b[1].bytes - a[1].bytes)) console.log(`  ${t.padEnd(24)} ${gb(e.bytes).padStart(10)}  ${e.objects.toLocaleString()} objects`)

  // Half-sent uploads are invisible in the listing above but are billed once their parts are stored.
  const open = await s3.send(new ListMultipartUploadsCommand({ Bucket, MaxUploads: 1000 }))
  const n = open.Uploads?.length ?? 0
  console.log(n ? `${n} unfinished upload${n === 1 ? '' : 's'} in progress (run "setup" to have old ones cleared automatically)` : 'No unfinished uploads.')
  // R2: first 10 GB per month free, then $0.015 per GB-month, and no charge for downloads.
  console.log(`Storage cost at R2's standard rate, after the 10 GB free: about US$${(Math.max(0, bytes / 1e9 - 10) * 0.015).toFixed(2)} a month.`)
}

const CORS_ID = 'tabi-photo-uploads'
const LIFECYCLE_ID = 'tabi-abort-stale-uploads'

// "No config yet" is an error from the API rather than an empty answer.
const current = async (command) => {
  try {
    return await s3.send(command)
  } catch (e) {
    if (/NoSuch(CORS|Lifecycle)Configuration|NotFound/.test(`${e.name} ${e.Code}`) || e.$metadata?.httpStatusCode === 404) return {}
    throw e
  }
}

// Adds two rules and leaves every other rule on the bucket exactly as it is. Setting CORS or lifecycle replaces the
// whole configuration, so the existing rules are read first and written back with ours merged in. Safe to run again.
async function setup(origins, dry) {
  if (!origins.length) need('Give at least one origin, e.g. https://tabi.example.com')
  const clean = origins.map((o) => o.replace(/\/+$/, ''))

  const oldCors = (await current(new GetBucketCorsCommand({ Bucket }))).CORSRules ?? []
  const otherCors = oldCors.filter((r) => r.ID !== CORS_ID)
  const ourCors = { ID: CORS_ID, AllowedOrigins: clean, AllowedMethods: ['GET', 'PUT', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 86400 }

  const oldLife = (await current(new GetBucketLifecycleConfigurationCommand({ Bucket }))).Rules ?? []
  const otherLife = oldLife.filter((r) => r.ID !== LIFECYCLE_ID)
  const ourLife = { ID: LIFECYCLE_ID, Status: 'Enabled', Filter: { Prefix: '' }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 3 } }

  console.log(`CORS: keeping ${otherCors.length} existing rule${otherCors.length === 1 ? '' : 's'}, ${oldCors.some((r) => r.ID === CORS_ID) ? 'updating' : 'adding'} the Tabi rule for ${clean.join(', ')}`)
  console.log(`Lifecycle: keeping ${otherLife.length} existing rule${otherLife.length === 1 ? '' : 's'}, ${oldLife.some((r) => r.ID === LIFECYCLE_ID) ? 'updating' : 'adding'} the rule that clears unfinished uploads after 3 days`)
  if (dry) return console.log('Dry run: nothing was changed.')

  await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [...otherCors, ourCors] } }))
  await s3.send(new PutBucketLifecycleConfigurationCommand({ Bucket, LifecycleConfiguration: { Rules: [...otherLife, ourLife] } }))
  console.log('Done.')
}

async function orphans(clear) {
  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  let account
  try {
    account = readServiceAccount()
  } catch (e) {
    need(e.message)
  }
  initializeApp({ credential: cert(account) })
  const db = getFirestore()
  const dayAgo = Date.now() - 24 * 3600_000

  // every object, grouped by the photo it belongs to
  const groups = new Map()
  let token
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: 'trips/', ContinuationToken: token, MaxKeys: 1000 }))
    for (const o of r.Contents ?? []) {
      const m = /^trips\/([^/]+)\/([^/]+)\//.exec(o.Key)
      if (!m) continue
      const g = groups.get(`${m[1]}/${m[2]}`) ?? { trip: m[1], photo: m[2], keys: [], bytes: 0, newest: 0 }
      g.keys.push(o.Key)
      g.bytes += o.Size ?? 0
      g.newest = Math.max(g.newest, o.LastModified?.getTime() ?? 0)
      groups.set(`${m[1]}/${m[2]}`, g)
    }
    token = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (token)

  // a trip that is gone has no photos at all, so everything of it counts as unused
  const known = new Map()
  const idsOf = async (trip) => {
    if (!known.has(trip)) {
      const t = await db.collection('trips').doc(trip).get()
      known.set(trip, t.exists ? new Set((await t.ref.collection('photos').select().get()).docs.map((d) => d.id)) : null)
    }
    return known.get(trip)
  }
  const unused = []
  let inUse = 0
  for (const g of groups.values()) {
    const ids = await idsOf(g.trip)
    if (ids?.has(g.photo) || g.newest > dayAgo) inUse++
    else unused.push(g)
  }
  const bytes = unused.reduce((n, g) => n + g.bytes, 0)
  console.log(`${groups.size.toLocaleString()} photos in the bucket, ${inUse.toLocaleString()} in use or under a day old.`)
  console.log(unused.length ? `${unused.length.toLocaleString()} are not used by any photo: ${gb(bytes)}, about $${((bytes / 1e9) * 0.015).toFixed(2)} a month.` : 'Nothing is wasted: every file belongs to a photo.')

  const open = await s3.send(new ListMultipartUploadsCommand({ Bucket, MaxUploads: 1000 }))
  const stale = (open.Uploads ?? []).filter((u) => (u.Initiated?.getTime() ?? 0) < dayAgo)
  console.log(stale.length ? `${stale.length} unfinished uploads older than a day.` : 'No stale unfinished uploads.')

  if (!clear) return console.log(unused.length || stale.length ? '\nNothing was changed. Run again with "delete" ticked to clear them.' : '')
  for (const g of unused) {
    for (let j = 0; j < g.keys.length; j += 1000) await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: g.keys.slice(j, j + 1000).map((Key) => ({ Key })), Quiet: true } }))
  }
  for (const u of stale) await s3.send(new AbortMultipartUploadCommand({ Bucket, Key: u.Key, UploadId: u.UploadId }))
  console.log(`Cleared ${unused.length.toLocaleString()} unused photos' files (${gb(bytes)}) and ${stale.length} unfinished uploads.`)
}

const [cmd, ...rest] = process.argv.slice(2)
try {
  if (cmd === 'check') await check(rest[0]?.replace(/\/+$/, ''))
  else if (cmd === 'size') await size()
  else if (cmd === 'orphans') await orphans(rest.includes('--delete'))
  else if (cmd === 'setup') await setup(rest.filter((a) => a !== '--dry-run'), rest.includes('--dry-run'))
  else need('Usage: node scripts/r2.mjs check <origin> | size | orphans [--delete] | setup <origin...> [--dry-run]')
} catch (e) {
  console.error(`\nFAIL  ${why(e)}`)
  if (cmd === 'setup' && /AccessDenied|Forbidden/.test(`${e?.name} ${e?.Code}`)) {
    const o = rest.filter((a) => a !== '--dry-run').map((a) => a.replace(/\/+$/, ''))
    console.error(`\nThis token cannot change bucket settings, so do it by hand: in Cloudflare open R2, the bucket, Settings, CORS Policy, and paste:\n\n${corsJson(o)}`)
  }
  process.exit(1)
}
