import { dropToken, googleConfigured, googleToken, hasToken } from './google'
import { cached, remember } from './geo'
import type { CalEvent } from './calendar'
import type { Trip } from '../types'

// Writes the trip into the user's own Google Calendar through the Calendar API, so Google handles the
// reminders itself. Needs an OAuth web client id (VITE_GOOGLE_CLIENT_ID). The narrow
// calendar.app.created scope only lets Tabi touch calendars it created.
const SCOPE = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'

export interface SyncState {
  calendarId: string
  hash: string
  at: number
  count: number
}

export const isConfigured = googleConfigured
const syncKey = (tripId: string) => `tabi:gcal:${tripId}`
export const lastSync = (tripId: string) => cached<SyncState>(syncKey(tripId))

// True while Google's one-hour access is still good, so a sync can run without asking the user.
export const hasValidToken = () => hasToken(SCOPE)

const accessToken = () => googleToken(SCOPE)

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

async function call(path: string, init: RequestInit = {}, retry = true): Promise<unknown> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json', ...init.headers },
  })
  if (res.status === 401 && retry) {
    dropToken(SCOPE)
    return call(path, init, false)
  }
  if (res.status === 204) return null
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError((body as { error?: { message?: string } }).error?.message ?? `Google Calendar error ${res.status}`, res.status)
  return body
}

const sha1 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

export const eventsHash = (events: CalEvent[]) => sha1(JSON.stringify(events))

const localEnd = (date: string, time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number)
  return new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m + minutes)).toISOString().slice(0, 19)
}

function body(trip: Trip, e: CalEvent, id: string) {
  const when = e.start.time
    ? {
        start: { dateTime: `${e.start.date}T${e.start.time}:00`, timeZone: e.start.tz ?? trip.timezone },
        end: e.endAt
          ? { dateTime: `${e.endAt.date}T${e.endAt.time}:00`, timeZone: e.endAt.tz }
          : { dateTime: localEnd(e.start.date, e.start.time, e.minutes ?? 60), timeZone: e.start.tz ?? trip.timezone },
      }
    : { start: { date: e.start.date }, end: { date: e.end }, transparency: 'transparent' }
  return {
    id,
    summary: e.title,
    description: e.description,
    location: e.location,
    ...when,
    reminders: e.reminders?.length
      ? { useDefault: false, overrides: e.reminders.map((minutes) => ({ method: 'popup', minutes })) }
      : { useDefault: false },
  }
}

async function eachLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) await fn(next)
    }),
  )
}

async function existingIds(calendarId: string) {
  const ids = new Set<string>()
  let page = ''
  do {
    const r = (await call(`/calendars/${calendarId}/events?maxResults=2500&fields=nextPageToken,items(id)${page}`)) as {
      items?: { id: string }[]
      nextPageToken?: string
    }
    r.items?.forEach((i) => ids.add(i.id))
    page = r.nextPageToken ? `&pageToken=${encodeURIComponent(r.nextPageToken)}` : ''
  } while (page)
  return ids
}

let running: Promise<SyncState> | undefined

// Only one sync at a time: a second call while one is running waits for it instead of racing it.
export function syncToGoogle(trip: Trip, events: CalEvent[], onProgress?: (done: number, total: number) => void): Promise<SyncState> {
  running ??= run(trip, events, onProgress).finally(() => {
    running = undefined
  })
  return running
}

async function run(trip: Trip, events: CalEvent[], onProgress?: (done: number, total: number) => void): Promise<SyncState> {
  await accessToken()
  const prior = lastSync(trip.id)
  let calendarId = prior?.calendarId ?? ''
  let have = new Set<string>()

  if (calendarId) {
    try {
      have = await existingIds(calendarId)
    } catch (e) {
      // the user deleted the calendar: start a fresh one
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) calendarId = ''
      else throw e
    }
  }
  if (!calendarId) {
    const made = (await call('/calendars', { method: 'POST', body: JSON.stringify({ summary: `Tabi: ${trip.name}`, timeZone: trip.timezone }) })) as { id: string }
    calendarId = made.id
  }

  const wanted = await Promise.all(events.map(async (e) => ({ e, id: `tabi${await sha1(e.id)}` })))
  const keep = new Set(wanted.map((w) => w.id))
  let done = 0
  const total = wanted.length + [...have].filter((id) => !keep.has(id)).length

  await eachLimited(wanted, 4, async ({ e, id }) => {
    const payload = JSON.stringify(body(trip, e, id))
    const put = () => call(`/calendars/${calendarId}/events/${id}`, { method: 'PUT', body: payload })
    if (have.has(id)) await put()
    else {
      try {
        await call(`/calendars/${calendarId}/events`, { method: 'POST', body: payload })
      } catch (err) {
        // a previously deleted event keeps its id reserved; updating it brings it back
        if (err instanceof ApiError && err.status === 409) await put()
        else throw err
      }
    }
    onProgress?.(++done, total)
  })

  await eachLimited(
    [...have].filter((id) => !keep.has(id)),
    4,
    async (id) => {
      await call(`/calendars/${calendarId}/events/${id}`, { method: 'DELETE' })
      onProgress?.(++done, total)
    },
  )

  const state = { calendarId, hash: await eventsHash(events), at: Date.now(), count: events.length }
  remember(syncKey(trip.id), state)
  return state
}
