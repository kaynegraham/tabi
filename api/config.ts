import { authenticate } from './_lib/auth.js'
import { canUseAdmin } from './_lib/google.js'
import { pluginDef, type PluginId } from './_lib/plugins.js'
import { publicFlags, savePlugin, statuses } from './_lib/settings.js'

// GET  /api/config            which extras are switched on (anyone, nothing secret)
// GET  /api/config?admin=1    every plugin's fields and where each value comes from, never the secret values (admins)
// POST /api/config            { plugin, values } saves; { plugin, test: true } checks the settings work (admins)
//
// Admins are the verified emails in ADMIN_EMAILS. The demo has no admins.

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const demo = () => /^(1|true|yes)$/i.test(process.env.DEMO_MODE ?? process.env.VITE_DEMO_MODE ?? '')

async function admin(request: Request): Promise<Response | null> {
  if (demo()) return json({ error: 'Settings are turned off in the demo' }, 403)
  const who = await authenticate(request)
  if (who instanceof Response) return who
  const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
  if (who.unverifiedEmail && admins.includes(who.unverifiedEmail)) return json({ error: 'Verify your email address first, then reload this page.', unverified: true }, 403)
  if (!who.email || !admins.includes(who.email)) return json({ error: 'Only the people listed in ADMIN_EMAILS can change settings' }, 403)
  return null
}

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('admin') !== '1') return json(await publicFlags())
  const denied = await admin(request)
  if (denied) return denied
  return json({ plugins: await statuses(), canSave: canUseAdmin() })
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return new Response('Forbidden', { status: 403 })
  const denied = await admin(request)
  if (denied) return denied

  let body: { plugin?: string; values?: Record<string, string | null>; test?: boolean }
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad request' }, 400)
  }
  const id = body.plugin as PluginId
  if (!pluginDef(id)) return json({ error: 'unknown plugin' }, 400)

  if (body.test) {
    try {
      const message =
        id === 'ai' ? await (await import('./ai.js')).testAi()
        : id === 'flights' ? await (await import('./flight.js')).testFlights()
        : id === 'photos' ? await (await import('./_lib/r2.js')).testBucket()
        : 'Nothing to test for this one'
      return json({ ok: true, message })
    } catch (e) {
      return json({ ok: false, message: (e as Error).message })
    }
  }

  if (!canUseAdmin()) {
    return json({ error: 'Saving here needs FIREBASE_SERVICE_ACCOUNT on the server. Run npm run setup, or set the environment variables instead.' }, 503)
  }
  try {
    await savePlugin(id, body.values ?? {})
  } catch (e) {
    return json({ error: (e as Error).message }, 400)
  }
  return json({ plugins: await statuses() })
}
