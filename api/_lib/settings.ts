import { canUseAdmin, incrementAdminField, patchAdminDoc, readAdminDoc, serviceAccount } from './google.js'
import { PLUGINS, pluginDef, type PluginId, type PluginStatus, type PublicFlags } from './plugins.js'

type Saved = Partial<Record<PluginId, Record<string, string>>>

let saved: { at: number; data: Saved } | null = null

async function savedSettings(): Promise<Saved> {
  if (saved && Date.now() - saved.at < 60_000) return saved.data
  let data: Saved = {}
  if (canUseAdmin()) {
    try {
      data = ((await readAdminDoc('settings/plugins')) ?? {}) as Saved
    } catch (e) {
      console.error('Could not read plugin settings:', (e as Error).message)
      if (saved) return saved.data
    }
  }
  saved = { at: Date.now(), data }
  return data
}

const AI_KEY_ENV: Record<string, string> = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY' }

function fromEnv(id: PluginId, field: string): string | undefined {
  const env = (n: string) => process.env[n] || undefined
  if (id === 'ai' && field === 'provider') return env('AI_PROVIDER') ?? Object.keys(AI_KEY_ENV).find((p) => env(AI_KEY_ENV[p]))
  if (id === 'ai' && field === 'apiKey') {
    const provider = fromEnv('ai', 'provider')
    return provider ? env(AI_KEY_ENV[provider] ?? '') : undefined
  }
  if (id === 'ai' && field === 'model') return env('AI_MODEL') ?? env('ANTHROPIC_MODEL')
  const def = pluginDef(id)?.fields.find((f) => f.name === field)
  return def?.env.map(env).find(Boolean)
}

// Values saved on the page win over environment variables.
export async function plugin(id: PluginId): Promise<Record<string, string>> {
  const page = (await savedSettings())[id] ?? {}
  const out: Record<string, string> = {}
  for (const f of pluginDef(id)?.fields ?? []) {
    const v = page[f.name] || fromEnv(id, f.name)
    if (v) out[f.name] = v
  }
  return out
}

export async function isOn(id: PluginId): Promise<boolean> {
  const values = await plugin(id)
  if (values.enabled === 'off') return false
  return (pluginDef(id)?.fields ?? []).filter((f) => f.required).every((f) => values[f.name])
}

export async function publicFlags(): Promise<PublicFlags> {
  const [ai, flights, photos, google, discover] = await Promise.all((['ai', 'flights', 'photos', 'google', 'discover'] as const).map(isOn))
  return { ai, flights, photos, google, discover, googleClientId: google ? (await plugin('google')).clientId : undefined }
}

export async function statuses(): Promise<PluginStatus[]> {
  const page = await savedSettings()
  return Promise.all(
    PLUGINS.map(async (p) => {
      const fields: PluginStatus['fields'] = {}
      for (const f of p.fields) {
        const pageValue = page[p.id]?.[f.name]
        const envValue = fromEnv(p.id, f.name)
        const value = pageValue || envValue
        fields[f.name] = { set: Boolean(value), source: pageValue ? 'page' : envValue ? 'env' : null, value: f.secret || !value ? undefined : value }
      }
      return { id: p.id, on: await isOn(p.id), fields }
    }),
  )
}

export const validLimit = (v: string) => /^\d{1,6}$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= 100_000

export async function savePlugin(id: PluginId, values: Record<string, string | null>) {
  const def = pluginDef(id)
  if (!def) throw new Error('unknown plugin')
  const changes: Record<string, unknown> = {}
  for (const f of def.fields) {
    if (!(f.name in values)) continue
    const v = values[f.name]
    if (v !== null && (typeof v !== 'string' || v.length > 4000)) throw new Error(`${f.label} is not valid`)
    if (v !== null && f.options && !f.options.includes(v)) throw new Error(`${f.label} must be one of ${f.options.join(', ')}`)
    if (f.name === 'monthlyLimit' && v !== null && v.trim() !== '' && !validLimit(v)) throw new Error(`${f.label} must be a whole number from 1 to 100,000, or blank for no limit`)
    changes[`${id}.${f.name}`] = v === null || v.trim() === '' ? null : v.trim()
  }
  await patchAdminDoc('settings/plugins', changes)
  saved = null
}

// A key only this server knows, for signing short-lived upload passes.
export function serverSecret(): string {
  const s = process.env.TABI_SECRET || serviceAccount()?.private_key || process.env.R2_SECRET_ACCESS_KEY || saved?.data.photos?.secretAccessKey
  if (!s) throw new Error('No server secret: set TABI_SECRET or FIREBASE_SERVICE_ACCOUNT')
  return s
}

// Counts one use of a paid plugin for this person this month and says whether it is still within the limit set at
// /config. Without the service account nothing can be counted, so only the hourly speed bump applies.
export async function withinMonthlyLimit(uid: string, id: PluginId): Promise<boolean> {
  const limit = Number((await plugin(id)).monthlyLimit)
  if (!limit || limit < 1 || !canUseAdmin()) return true
  const month = new Date().toISOString().slice(0, 7).replace('-', '')
  try {
    return (await incrementAdminField(`usage/${uid}`, `${id}_${month}`)) <= limit
  } catch (e) {
    console.error('Could not count plugin use:', (e as Error).message)
    return true
  }
}
