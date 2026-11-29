// Sends the sign-in emails (confirm your email, reset your password, sign-in link) in Tabi's own style instead of
// Firebase's plain ones. Firebase makes the one-time link, Resend delivers the email. Without RESEND_API_KEY or the
// service account this answers 501 and the app falls back to Firebase sending its own email, so nothing breaks.
import { authenticate } from './_lib/auth.js'
import { accessToken, serviceAccount } from './_lib/google.js'
import { authEmail, type AuthEmailKind } from './_lib/emails.js'
import { limited, tooMany } from './_lib/limit.js'

const REQUEST_TYPE: Record<AuthEmailKind, string> = { verify: 'VERIFY_EMAIL', reset: 'PASSWORD_RESET', signin: 'EMAIL_SIGNIN' }
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

function appUrl(request: Request) {
  return (process.env.APP_URL || process.env.VITE_APP_URL || new URL(request.url).origin).replace(/\/$/, '')
}

// Firebase's link points at its own page. Tabi keeps the one-time code and sends people to its own page instead.
function tabiLink(oobLink: string, kind: AuthEmailKind, base: string, back: string) {
  const from = new URL(oobLink)
  const params = new URLSearchParams()
  for (const k of ['mode', 'oobCode', 'apiKey', 'lang']) {
    const v = from.searchParams.get(k)
    if (v) params.set(k, v)
  }
  if (kind === 'signin') return `${back}?${params}`
  params.set('continueUrl', back)
  return `${base}/auth/action?${params}`
}

async function makeLink(kind: AuthEmailKind, email: string, back: string): Promise<string | null> {
  const project = serviceAccount()?.project_id
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:sendOobCode`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ requestType: REQUEST_TYPE[kind], email, returnOobLink: true, continueUrl: back, ...(kind === 'signin' ? { canHandleCodeInApp: true } : {}) }),
  })
  const body = (await res.json().catch(() => ({}))) as { oobLink?: string; error?: { message?: string } }
  if (res.ok && body.oobLink) return body.oobLink
  // an unknown address gets the same answer as a known one, so this cannot be used to find out who has an account
  if (/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(body.error?.message ?? '')) return null
  throw new Error(`Firebase could not make the link: ${body.error?.message ?? res.status}`)
}

async function send(to: string, kind: AuthEmailKind, link: string, base: string) {
  const from = process.env.EMAIL_FROM || 'Tabi <hello@tabi.com.au>'
  const { subject, html, text } = authEmail(kind, link, { appUrl: base, operator: process.env.OPERATOR_NAME, contact: process.env.CONTACT_EMAIL })
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text, ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}) }),
  })
  if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${(await res.text()).slice(0, 200)}`)
}

export async function POST(request: Request) {
  if (!process.env.RESEND_API_KEY || !serviceAccount()) return json({ fallback: true }, 501)
  if (request.headers.get('sec-fetch-site') && request.headers.get('sec-fetch-site') !== 'same-origin') return new Response('Forbidden', { status: 403 })

  const body = (await request.json().catch(() => ({}))) as { kind?: string; email?: string; path?: string }
  const kind = body.kind as AuthEmailKind
  if (!(kind in REQUEST_TYPE)) return json({ error: 'Unknown email' }, 400)

  const base = appUrl(request)
  const path = typeof body.path === 'string' && /^\/[\w\-/]{0,200}$/.test(body.path) ? body.path : '/'
  const back = `${base}${path}`
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'

  let email: string
  if (kind === 'verify') {
    // only the signed-in person can ask for their own confirmation email
    const who = await authenticate(request)
    if (who instanceof Response) return who
    if (who.email) return json({ ok: true, already: true })
    if (!who.unverifiedEmail) return json({ error: 'This account has no email address' }, 400)
    email = who.unverifiedEmail
  } else {
    email = String(body.email ?? '').trim().toLowerCase()
    if (!EMAIL.test(email) || email.length > 320) return json({ error: 'That email address does not look right' }, 400)
  }

  // a few emails an hour per address and per network, so this cannot be used to flood someone's inbox
  if (limited(`mail:${email}`, 5) || limited(`mail-ip:${ip}`, 20)) return tooMany()

  try {
    const link = await makeLink(kind, email, back)
    if (link) await send(email, kind, tabiLink(link, kind, base, back), base)
    return json({ ok: true })
  } catch (e) {
    console.error(e)
    // let the app fall back to Firebase's own email rather than leave someone stuck
    return json({ fallback: true }, 502)
  }
}
