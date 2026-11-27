import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload } from 'jose'

const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

// The Auth emulator signs nothing, so its tokens are only decoded, and only when the emulator is configured. Never set
// FIREBASE_AUTH_EMULATOR_HOST on a real deployment.
async function verify(token: string, project: string): Promise<JWTPayload> {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    const payload = decodeJwt(token)
    if (payload.aud !== project) throw new Error('wrong project')
    return payload
  }
  return (await jwtVerify(token, keys, { issuer: `https://securetoken.google.com/${project}`, audience: project })).payload
}

// Every function here is called by the signed-in app, so each one checks the caller's Firebase ID token.
// Without this anyone could script the endpoints and spend the flight API quota or use the link preview as a proxy.
export async function authenticate(request: Request): Promise<{ uid: string; email?: string; unverifiedEmail?: string } | Response> {
  const project = process.env.FIREBASE_PROJECT_ID ?? process.env.VITE_FIREBASE_PROJECT_ID
  if (!project) return Response.json({ error: 'FIREBASE_PROJECT_ID is not set' }, { status: 503 })

  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer /i, '')
  if (!token) return new Response('Unauthorized', { status: 401 })
  try {
    const payload = await verify(token, project)
    // Demo guests are anonymous and must not spend AI, flight or storage quota.
    const provider = (payload.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider
    if (provider === 'anonymous') return Response.json({ error: 'Not available in the demo' }, { status: 403 })
    if (!payload.sub) return new Response('Unauthorized', { status: 401 })
    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined
    return payload.email_verified === true ? { uid: payload.sub, email } : { uid: payload.sub, unverifiedEmail: email }
  } catch {
    return new Response('Unauthorized', { status: 401 })
  }
}

export async function requireUser(request: Request): Promise<Response | null> {
  const who = await authenticate(request)
  return who instanceof Response ? who : null
}
