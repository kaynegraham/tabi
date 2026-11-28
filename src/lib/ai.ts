import { apiFetch } from './api'
import { country, countryForZone } from '../destinations/countries'
import type { DestinationPack } from '../destinations/types'

export type AiKind = 'translate' | 'receipt' | 'ticket' | 'place' | 'copilot'

export class AiError extends Error {
  constructor(
    message: string,
    public code: 'not-configured' | 'slow' | 'busy' | 'bad-image' | 'failed',
  ) {
    super(message)
  }
}

// Where the trip is, so the AI reads the right language and currency.
export interface AiPlace {
  country: string
  language: string
  currency: string
  hints?: string
}

export function aiPlace(trip: { country?: string; timezone: string; currency?: string }, pack: DestinationPack | null): AiPlace | undefined {
  const c = country(trip.country || countryForZone(trip.timezone))
  if (!c) return undefined
  return { country: c.name, language: c.language, currency: trip.currency || c.currency, hints: pack?.aiHints }
}

export async function ai(body: { kind: AiKind; image?: string; text?: string; context?: string; place?: AiPlace; messages?: { role: 'user' | 'assistant'; content: string }[] }, signal?: AbortSignal): Promise<string> {
  let res: Response
  try {
    res = await apiFetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new AiError('Could not reach Tabi. Check your connection.', 'failed')
  }
  if (res.status === 501 || res.status === 404 || !(res.headers.get('content-type') ?? '').includes('json')) throw new AiError('The AI helper is not switched on for this copy of Tabi yet.', 'not-configured')
  if (res.status === 403) throw new AiError('The AI helper is not available in the demo.', 'not-configured')
  if (res.status === 429) {
    const monthly = ((await res.json().catch(() => ({}))) as { error?: string }).error === 'monthly limit'
    throw new AiError(monthly ? 'You have used this month\'s AI requests on this copy of Tabi.' : 'That is a lot of requests. Try again in a little while.', 'slow')
  }
  if (res.status === 503) {
    const detail = ((await res.json().catch(() => ({}))) as { detail?: string }).detail
    throw new AiError(`The AI is busy or out of free quota right now.${detail ? ` (${detail})` : ''} Try again in a minute.`, 'busy')
  }
  if (res.status === 413) throw new AiError('That photo is too big or not a normal image.', 'bad-image')
  if (!res.ok) {
    const detail = ((await res.json().catch(() => ({}))) as { detail?: string }).detail
    throw new AiError(detail ? `The AI service said: ${detail}` : 'Something went wrong. Try again.', 'failed')
  }
  return ((await res.json()) as { text: string }).text
}

// Models sometimes wrap JSON in a fence or add a sentence; take the outermost braces.
export function parseJson<T>(text: string): T | null {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  try {
    return JSON.parse(text.slice(a, b + 1)) as T
  } catch {
    return null
  }
}
