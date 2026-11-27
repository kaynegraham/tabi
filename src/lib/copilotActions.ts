import { findDupe } from './dupes'
import { newTrainRef, removeTrain, saveTrain, addIdea, editIdea, removeIdea, scheduleIdea, unscheduleIdea } from './db'
import { nextOrder } from './schedule'
import { CATEGORIES } from './constants'
import type { User } from 'firebase/auth'
import type { Category, Idea, Priority, TransportKind } from '../types'

export type Action =
  | { type: 'add_idea'; title: string; city: string; category: Category; priority: Priority; day?: string; time?: string; notes?: string }
  | { type: 'schedule'; title: string; day: string; time?: string }
  | { type: 'add_booking'; kind: TransportKind; from: string; to: string; day: string; time?: string; arrive?: string; line?: string; ref?: string; seats?: string }

const CATS = new Set(CATEGORIES.map((c) => c.value))
const PRIOS = new Set(['must', 'keen', 'maybe'])
const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().slice(0, max) : '')

// The model ends an answer with <actions>[...]</actions>. Split it off and keep only well-formed, in-range actions.
export function splitActions(text: string, o: { days: string[]; city: string }): { text: string; actions: Action[] } {
  const m = /<actions>([\s\S]*?)<\/actions>/i.exec(text)
  const visible = text.replace(/<actions>[\s\S]*?(<\/actions>|$)/i, '').trim()
  if (!m) return { text: visible, actions: [] }
  let raw: unknown
  try {
    raw = JSON.parse(m[1])
  } catch {
    return { text: visible, actions: [] }
  }
  const actions: Action[] = []
  for (const a of Array.isArray(raw) ? raw.slice(0, 8) : []) {
    if (a?.type === 'add_booking') {
      const from = clean(a.from, 80)
      const to = clean(a.to, 80)
      const when = typeof a.day === 'string' && o.days.includes(a.day) ? a.day : ''
      const hhmm = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined)
      if (from && to && when) {
        actions.push({
          type: 'add_booking',
          kind: ['train', 'bus', 'ferry', 'taxi', 'other'].includes(a.kind) ? a.kind : 'train',
          from,
          to,
          day: when,
          ...(hhmm(a.time) ? { time: hhmm(a.time) } : {}),
          ...(hhmm(a.arrive) ? { arrive: hhmm(a.arrive) } : {}),
          ...(clean(a.line, 80) ? { line: clean(a.line, 80) } : {}),
          ...(clean(a.ref, 40) ? { ref: clean(a.ref, 40) } : {}),
          ...(clean(a.seats, 60) ? { seats: clean(a.seats, 60) } : {}),
        })
      }
      continue
    }
    const title = clean(a?.title, 120)
    if (!title) continue
    const day = typeof a.day === 'string' && o.days.includes(a.day) ? a.day : undefined
    const time = typeof a.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) ? a.time : undefined
    if (a.type === 'add_idea') {
      actions.push({
        type: 'add_idea',
        title,
        city: clean(a.city, 60) || o.city,
        category: CATS.has(a.category) ? a.category : 'other',
        priority: PRIOS.has(a.priority) ? a.priority : 'keen',
        ...(day ? { day } : {}),
        ...(day && time ? { time } : {}),
        ...(clean(a.notes, 200) ? { notes: clean(a.notes, 200) } : {}),
      })
    } else if (a.type === 'schedule' && day) {
      actions.push({ type: 'schedule', title, day, ...(time ? { time } : {}) })
    }
  }
  return { text: visible, actions }
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const findIdea = (ideas: Idea[], title: string) => ideas.find((i) => norm(i.title) === norm(title)) ?? ideas.find((i) => norm(i.title).includes(norm(title)) || norm(title).includes(norm(i.title)))

export function describe(a: Action, ideas: Idea[]) {
  if (a.type === 'add_booking') return `Add ${a.kind} ${a.from} → ${a.to} on ${a.day}${a.time ? ` at ${a.time}` : ''}`
  if (a.type === 'add_idea' && findDupe(ideas, a.title)) return `"${a.title}" is already in your ideas`
  if (a.type === 'add_idea') return `Add "${a.title}" (${a.city})${a.day ? ` on ${a.day}${a.time ? ` at ${a.time}` : ''}` : ' to your ideas'}`
  const found = findIdea(ideas, a.title)
  return found ? `Move "${found.title}" to ${a.day}${a.time ? ` at ${a.time}` : ''}` : `Move "${a.title}" (not found in your ideas)`
}

// Does the change and returns how to take it back, or null when nothing could be done (an idea to move that is not saved).
export function apply(a: Action, tripId: string, user: User, ideas: Idea[]): { undo: () => void } | null {
  if (a.type === 'add_booking') {
    const id = newTrainRef(tripId).id
    saveTrain(tripId, id, { kind: a.kind, date: a.day, time: a.time ?? '', from: a.from, to: a.to, arrive: a.arrive ?? '', line: a.line ?? '', seats: a.seats ?? '', ref: a.ref ?? '', createdAt: Date.now() })
    return { undo: () => removeTrain(tripId, id) }
  }
  if (a.type === 'add_idea') {
    if (findDupe(ideas, a.title)) return null
    const id = addIdea(tripId, user, {
      title: a.title,
      city: a.city,
      category: a.category,
      priority: a.priority,
      ...(a.notes ? { notes: a.notes } : {}),
      ...(a.day ? { scheduledDay: a.day, order: nextOrder(ideas, a.day), ...(a.time ? { scheduledTime: a.time } : {}) } : {}),
    })
    return { undo: () => removeIdea(tripId, id) }
  }
  const idea = findIdea(ideas, a.title)
  if (!idea) return null
  const before = { day: idea.scheduledDay, time: idea.scheduledTime ?? null, order: idea.order }
  scheduleIdea(tripId, idea.id, a.day, nextOrder(ideas, a.day))
  if (a.time) editIdea(tripId, idea.id, { scheduledTime: a.time })
  return {
    undo: () => {
      if (before.day) {
        scheduleIdea(tripId, idea.id, before.day, before.order)
        editIdea(tripId, idea.id, { scheduledTime: before.time })
      } else unscheduleIdea(tripId, idea.id)
    },
  }
}
