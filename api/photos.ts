import { authenticate } from './_lib/auth.js'
import * as r2 from './_lib/r2.js'
import { contentTypeFor, isMedia } from './_lib/formats.js'
import { isMember, passIsGood, signPass } from './_lib/members.js'
import { limited, tooMany } from './_lib/limit.js'
import { withinMonthlyLimit } from './_lib/settings.js'

// Signs and supervises photo uploads to R2. The bytes themselves go from the browser straight to R2.
//
//   GET  /api/photos                 is storage set up, and what are the limits
//   POST /api/photos {action, ...}   start | sign | complete | abort | get | remove | usage
//
// Everything past the sign-in check also proves the caller belongs to the trip, by asking Firestore for the trip
// with the caller's own token, so the same security rules that guard the app guard the photos.

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const bad = (error: string, status = 400) => json({ error }, status)

export async function GET(request: Request) {
  const who = await authenticate(request)
  if (who instanceof Response) return who
  await r2.load()
  return json({ enabled: r2.configured(), maxFileBytes: r2.maxFileBytes(), partSize: r2.PART })
}

interface Body {
  action?: string
  tripId?: unknown
  photoId?: unknown
  name?: unknown
  size?: unknown
  type?: unknown
  preview?: unknown
  uploadId?: unknown
  parts?: unknown
  keys?: unknown
  download?: unknown
}

const sizeOf = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0)

export async function POST(request: Request) {
  const who = await authenticate(request)
  if (who instanceof Response) return who
  await r2.load()
  if (!r2.configured()) return bad('Photo storage is not set up', 503)

  let b: Body
  try {
    b = (await request.json()) as Body
  } catch {
    return bad('Bad request')
  }
  if (!r2.isTripId(b.tripId)) return bad('Bad trip')
  const tripId = b.tripId
  let member: boolean
  try {
    member = (b.action !== 'pass' && (await passIsGood(request, who.uid, tripId))) || (await isMember(request, who.uid, tripId))
  } catch (e) {
    const code = Number((e as Error).message)
    if (code === 429) return bad("The database's daily limit has been reached. It resets overnight (US Pacific time), or switch the Firebase project to the pay-as-you-go plan.", 503)
    return bad(`Busy, try again in a moment (database answered ${code || 'nothing'})`, 503)
  }
  if (!member) return bad('Not a member of this trip', 403)

  try {
    switch (b.action) {
      // Begin, or carry on, one photo. Answers with everything the browser needs to send it.
      case 'start': {
        // a generous cap on new uploads per person per hour, so one account cannot fill the bucket unattended
        if (limited(`photos:${who.uid}`, 3000)) return tooMany()
        if (!(await withinMonthlyLimit(who.uid, 'photos'))) return bad('You have reached this month\'s upload limit on this copy of Tabi.', 429)
        if (!r2.isPhotoId(b.photoId)) return bad('Bad photo')
        const size = sizeOf(b.size)
        if (!size) return bad('Empty file')
        if (size > r2.maxFileBytes()) return bad(`Over the ${Math.round(r2.maxFileBytes() / 1024 / 1024)} MB limit for one file`, 413)
        const name = typeof b.name === 'string' ? b.name : ''
        if (!isMedia(name, typeof b.type === 'string' ? b.type : '')) return bad('That kind of file is not a supported photo or video (JPG, PNG, HEIC, RAW, MP4, MOV and similar are)', 415)
        // The type is part of the signature, so the browser is told which one to send.
        const type = contentTypeFor(name, typeof b.type === 'string' ? b.type : '')
        const key = r2.originalKey(tripId, b.photoId, b.name)
        const previewUrl = b.preview ? await r2.signPut(r2.previewKey(tripId, b.photoId), 'image/jpeg') : undefined

        // Already there from an earlier attempt that died after the last byte: nothing left to send.
        const have = await r2.head(key)
        if (have && have.size === size) return json({ done: true, key, type, previewUrl })

        if (size <= r2.PART) return json({ mode: 'single', key, type, url: await r2.signPut(key, type), previewUrl })

        const partSize = r2.partSizeFor(size)
        let uploadId = typeof b.uploadId === 'string' && b.uploadId.length < 400 ? b.uploadId : ''
        let done = uploadId ? await r2.listParts(key, uploadId) : null
        if (!done) {
          uploadId = await r2.createMultipart(key, type)
          done = []
        }
        return json({ mode: 'multipart', key, type, uploadId, partSize, count: r2.partCount(size), done, previewUrl })
      }

      // Signed URLs for a batch of parts. Asked for a few at a time so they are fresh when used.
      case 'sign': {
        if (!r2.isPhotoId(b.photoId) || typeof b.uploadId !== 'string') return bad('Bad upload')
        const nums = Array.isArray(b.parts) ? b.parts.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 10000).slice(0, 64) : []
        if (!nums.length) return bad('No parts')
        const key = r2.originalKey(tripId, b.photoId, b.name)
        const urls = await Promise.all(nums.map((n) => r2.signPart(key, b.uploadId as string, n)))
        return json({ urls: Object.fromEntries(nums.map((n, i) => [n, urls[i]])) })
      }

      // Stitch the parts together, then check the object really is the size the browser said it sent.
      case 'complete': {
        if (!r2.isPhotoId(b.photoId)) return bad('Bad photo')
        const size = sizeOf(b.size)
        if (!size) return bad('Missing size')
        const key = r2.originalKey(tripId, b.photoId, b.name)
        if (typeof b.uploadId === 'string' && b.uploadId) {
          const parts = Array.isArray(b.parts) ? (b.parts as { n?: unknown; etag?: unknown }[]).filter((p) => Number.isInteger(p.n) && typeof p.etag === 'string').map((p) => ({ n: p.n as number, etag: p.etag as string })) : []
          if (!parts.length || parts.length !== r2.partCount(size)) return bad('Parts are missing')
          try {
            await r2.complete(key, b.uploadId, parts)
          } catch (e) {
            // A retry after a lost response finds the work already done.
            const have = await r2.head(key)
            if (!have || have.size !== size) throw e
          }
        }
        const have = await r2.head(key)
        if (!have) return bad('The photo did not arrive', 409)
        if (have.size !== size) {
          await r2.removeKey(key)
          return bad('The photo arrived incomplete, please try again', 409)
        }
        return json({ ok: true, key })
      }

      case 'abort': {
        if (!r2.isPhotoId(b.photoId) || typeof b.uploadId !== 'string') return bad('Bad upload')
        await r2.abort(r2.originalKey(tripId, b.photoId, b.name), b.uploadId)
        return json({ ok: true })
      }

      // Short-lived links to view or download photos already stored.
      case 'get': {
        const keys = Array.isArray(b.keys) ? b.keys.slice(0, 60) : []
        if (!keys.length || !keys.every((k) => r2.keyInTrip(tripId, k))) return bad('Bad keys')
        const urls = await Promise.all(keys.map((k) => r2.signGet(k as string, b.download ? String(b.download) : undefined)))
        return json({ urls: Object.fromEntries(keys.map((k, i) => [k, urls[i]])) })
      }

      // Delete one photo's files (original and preview), or the whole trip's when no photo is named.
      case 'remove': {
        if (b.photoId !== undefined && !r2.isPhotoId(b.photoId)) return bad('Bad photo')
        const gone = await r2.removeAll(r2.prefix(tripId, b.photoId as string | undefined))
        return json({ ok: true, gone })
      }

      case 'usage':
        return json(await r2.usage(r2.prefix(tripId)))

      // a signed note that the membership check passed, so a big upload asks the database once, not once per file
      case 'pass':
        return json({ pass: await signPass(who.uid, tripId) })

      default:
        return bad('Unknown action')
    }
  } catch (e) {
    console.error('photos', b.action, e)
    return bad('Photo storage had a problem, try again', 502)
  }
}
