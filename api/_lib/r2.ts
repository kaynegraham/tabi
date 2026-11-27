import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { extension } from './formats.js'
import { plugin } from './settings.js'

// Original photos live in a Cloudflare R2 bucket (S3 compatible). The browser sends the bytes straight to R2 using
// short-lived signed URLs, so a 40 MB photo never passes through a serverless function and the size limit of one
// request does not apply. These helpers only ever sign, list and tidy up.
//

const MiB = 1024 * 1024
export const MIN_PART = 5 * MiB
export const PART = 16 * MiB
// R2 allows 10,000 parts per upload. Stay well under it so a very large file just gets bigger parts.
const MAX_PARTS = 9000

// The values come from the /config page or the R2_ environment variables. Call load() at the start of each request.
let conf: Record<string, string> = {}
let cached: S3Client | undefined
export async function load() {
  const next = await plugin('photos')
  if (JSON.stringify(next) !== JSON.stringify(conf)) cached = undefined
  conf = next
}

export const configured = () => conf.enabled !== 'off' && Boolean(conf.accessKeyId && conf.secretAccessKey && conf.bucket && (conf.accountId || conf.endpoint))
export const maxFileBytes = () => Math.max(1, Number(conf.maxFileMb || 2048)) * MiB
const bucket = () => conf.bucket

function s3() {
  cached ??= new S3Client({
    region: 'auto',
    endpoint: conf.endpoint || `https://${conf.accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId: conf.accessKeyId, secretAccessKey: conf.secretAccessKey },
    // The newer SDK adds checksum headers that a browser PUT to a signed URL cannot satisfy.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  return cached
}

// ---- keys: always built here from ids that were checked, never taken from the request as a path ----

export const TRIP_ID = /^[A-Za-z0-9_-]{1,64}$/
export const PHOTO_ID = /^[A-Za-z0-9_-]{8,64}$/
export const isTripId = (s: unknown): s is string => typeof s === 'string' && TRIP_ID.test(s)
export const isPhotoId = (s: unknown): s is string => typeof s === 'string' && PHOTO_ID.test(s)

export const prefix = (tripId: string, photoId?: string) => `trips/${tripId}/${photoId ? `${photoId}/` : ''}`
export function extOf(name: unknown) {
  return extension(typeof name === 'string' ? name : '') || 'bin'
}
export const originalKey = (tripId: string, photoId: string, name: unknown) => `${prefix(tripId, photoId)}original.${extOf(name)}`
export const previewKey = (tripId: string, photoId: string) => `${prefix(tripId, photoId)}preview.jpg`
// A key the client sends back (to view or download) must sit inside the trip it proved membership of.
export const keyInTrip = (tripId: string, key: unknown): key is string =>
  typeof key === 'string' && key.startsWith(prefix(tripId)) && !key.includes('..') && !key.includes('//') && key.length < 300

export function partSizeFor(size: number) {
  return Math.max(PART, Math.ceil(size / MAX_PARTS / MiB) * MiB)
}
export const partCount = (size: number) => Math.ceil(size / partSizeFor(size))

const safeName = (n: unknown) => (typeof n === 'string' ? n : 'photo').replace(/[^\w .()-]/g, '_').slice(0, 120) || 'photo'

// ---- uploads ----

const missing = (e: unknown, ...codes: string[]) => {
  const x = e as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } }
  return codes.includes(x.name ?? '') || codes.includes(x.Code ?? '') || x.$metadata?.httpStatusCode === 404
}

export async function head(key: string) {
  try {
    const r = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }))
    return { size: r.ContentLength ?? 0 }
  } catch (e) {
    if (missing(e, 'NotFound', 'NoSuchKey')) return null
    throw e
  }
}

export async function createMultipart(key: string, type: string) {
  const r = await s3().send(new CreateMultipartUploadCommand({ Bucket: bucket(), Key: key, ContentType: type, CacheControl: 'private, max-age=31536000, immutable' }))
  if (!r.UploadId) throw new Error('R2 gave no upload id')
  return r.UploadId
}

// What R2 already holds for an upload, so an interrupted one carries on instead of starting again.
export async function listParts(key: string, uploadId: string) {
  const out: { n: number; etag: string; size: number }[] = []
  let marker: string | undefined
  try {
    for (;;) {
      const r = await s3().send(new ListPartsCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumberMarker: marker, MaxParts: 1000 }))
      for (const p of r.Parts ?? []) if (p.PartNumber && p.ETag) out.push({ n: p.PartNumber, etag: p.ETag, size: p.Size ?? 0 })
      if (!r.IsTruncated || !r.NextPartNumberMarker) break
      marker = r.NextPartNumberMarker
    }
  } catch (e) {
    if (missing(e, 'NoSuchUpload')) return null
    throw e
  }
  return out
}

export const signPart = (key: string, uploadId: string, n: number, expiresIn = 6 * 3600) =>
  getSignedUrl(s3(), new UploadPartCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumber: n }), { expiresIn })

// One signed PUT for a small file. The client must send the same Content-Type, which is part of the signature.
export const signPut = (key: string, type: string, expiresIn = 6 * 3600) =>
  getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: type, CacheControl: 'private, max-age=31536000, immutable' }), { expiresIn, signableHeaders: new Set(['content-type']) })

export async function complete(key: string, uploadId: string, parts: { n: number; etag: string }[]) {
  const sorted = [...parts].sort((a, b) => a.n - b.n)
  await s3().send(new CompleteMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, MultipartUpload: { Parts: sorted.map((p) => ({ PartNumber: p.n, ETag: p.etag })) } }))
}

export async function abort(key: string, uploadId: string) {
  try {
    await s3().send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId }))
  } catch (e) {
    if (!missing(e, 'NoSuchUpload')) throw e
  }
}

// ---- reading ----

// The link stays the same for twelve hours so the browser can cache the image, and is valid for at least a day.
const SLOT = 12 * 3600_000
export function signGet(key: string, downloadName?: string) {
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key, ...(downloadName ? { ResponseContentDisposition: `attachment; filename="${safeName(downloadName)}"` } : {}) }),
    { expiresIn: (3 * SLOT) / 1000, signingDate: new Date(Math.floor(Date.now() / SLOT) * SLOT) },
  )
}

// ---- tidying and totals ----

async function* objects(pfx: string) {
  let token: string | undefined
  do {
    const r = await s3().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: pfx, ContinuationToken: token, MaxKeys: 1000 }))
    for (const o of r.Contents ?? []) if (o.Key) yield { key: o.Key, size: o.Size ?? 0 }
    token = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (token)
}

export async function removeAll(pfx: string) {
  let gone = 0
  let batch: { Key: string }[] = []
  const flush = async () => {
    if (!batch.length) return
    await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: batch, Quiet: true } }))
    gone += batch.length
    batch = []
  }
  for await (const o of objects(pfx)) {
    batch.push({ Key: o.key })
    if (batch.length === 1000) await flush()
  }
  await flush()
  return gone
}

export async function removeKey(key: string) {
  await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: [{ Key: key }], Quiet: true } }))
}

export async function usage(pfx: string) {
  let bytes = 0
  let files = 0
  for await (const o of objects(pfx)) {
    bytes += o.size
    files++
  }
  return { bytes, files }
}

export async function testBucket(): Promise<string> {
  await load()
  if (!configured()) throw new Error('Fill in the account ID, keys and bucket first')
  await s3().send(new ListObjectsV2Command({ Bucket: bucket(), MaxKeys: 1 }))
  return `Connected to the bucket ${bucket()}`
}
