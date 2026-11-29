import { collection, doc, onSnapshot } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { deleteDoc, setDoc, writeBatch } from './writes'
import { db } from '../store'
import { LIMITS } from './validate'

// A person's profile has two parts. The card (name, home city, travel style) is visible to anyone signed in to Tabi.
// The details (diet, allergies, birthday, emergency contact) are only visible to the people you follow, and only the
// fields you choose to share; the full copy stays in your own users/{uid} document, which nobody else can read.

export const STYLES = ['Early riser', 'Night owl', 'Foodie', 'Coffee first', 'Car spotter', 'Hiker', 'Museums', 'Shopping', 'Photographer', 'Planner', 'Go with the flow', 'Budget', 'Treat yourself'] as const

export interface Card {
  id: string
  name?: string
  homeCity?: string
  style?: string[]
  updatedAt?: number
}

export const DETAIL_FIELDS = ['diet', 'allergies', 'birthday', 'emergency', 'homeCurrency'] as const
export type DetailField = (typeof DETAIL_FIELDS)[number]
export type Details = Partial<Record<DetailField, string>>

export const DETAIL_LABELS: Record<DetailField, string> = {
  diet: 'Food preferences',
  allergies: 'Allergies',
  birthday: 'Birthday',
  emergency: 'Emergency contact',
  homeCurrency: 'Home currency',
}

export const DETAIL_LIMITS: Record<DetailField, number> = { diet: 200, allergies: 200, birthday: 5, emergency: 200, homeCurrency: 3 }

export interface MyProfile {
  card: Omit<Card, 'id'>
  details: Details
  // which details the people you follow can see
  share: Partial<Record<DetailField, boolean>>
}

export interface Follow {
  id: string
  name: string
  since: number
}

const clip = (v: string | undefined, max: number) => (v ?? '').trim().slice(0, max)

export async function saveMyProfile(uid: string, p: MyProfile) {
  const card = {
    name: clip(p.card.name, LIMITS.personName),
    homeCity: clip(p.card.homeCity, LIMITS.city),
    style: (p.card.style ?? []).filter((s) => (STYLES as readonly string[]).includes(s)).slice(0, 12),
    updatedAt: Date.now(),
  }
  const details: Details = Object.fromEntries(DETAIL_FIELDS.map((f) => [f, clip(p.details[f], DETAIL_LIMITS[f])]).filter(([, v]) => v))
  const shared: Details = Object.fromEntries(Object.entries(details).filter(([f]) => p.share[f as DetailField]))
  const batch = writeBatch(db)
  batch.set(doc(db, 'profiles', uid), card)
  batch.set(doc(db, 'profiles', uid, 'shared', 'details'), shared)
  batch.set(doc(db, 'users', uid), { name: card.name, profile: { details, share: p.share } }, { merge: true })
  await batch.commit()
}

export const follow = (uid: string, other: { id: string; name: string }) => setDoc(doc(db, 'users', uid, 'following', other.id), { name: other.name.slice(0, LIMITS.personName), since: Date.now() })
export const unfollow = (uid: string, otherId: string) => deleteDoc(doc(db, 'users', uid, 'following', otherId))
export const saveNote = (uid: string, otherId: string, text: string) =>
  text.trim() ? setDoc(doc(db, 'users', uid, 'notes', otherId), { text: text.trim().slice(0, 2000), updatedAt: Date.now() }) : deleteDoc(doc(db, 'users', uid, 'notes', otherId))

export function useFollowing(uid: string | undefined) {
  const [list, setList] = useState<Follow[]>([])
  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      collection(db, 'users', uid, 'following'),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Follow, 'id'>) })).sort((a, b) => a.name.localeCompare(b.name))),
      () => setList([]),
    )
  }, [uid])
  return list
}

export function useMyProfile(uid: string | undefined) {
  const [p, setP] = useState<MyProfile | null>(null)
  useEffect(() => {
    if (!uid) return
    let card: Omit<Card, 'id'> = {}
    let mine: { details?: Details; share?: MyProfile['share'] } = {}
    let got = 0
    const emit = () => got >= 2 && setP({ card, details: mine.details ?? {}, share: mine.share ?? {} })
    const a = onSnapshot(doc(db, 'profiles', uid), (s) => ((card = (s.data() as Card) ?? {}), got++, emit()), () => (got++, emit()))
    const b = onSnapshot(doc(db, 'users', uid), (s) => ((mine = (s.data()?.profile as typeof mine) ?? {}), got++, emit()), () => (got++, emit()))
    return () => {
      a()
      b()
    }
  }, [uid])
  return p
}

// Someone else's profile as you are allowed to see it: the card always, the details only if they follow you.
export function useTheirProfile(viewer: string | undefined, uid: string) {
  const [card, setCard] = useState<Card | null>(null)
  const [details, setDetails] = useState<Details | null>(null)
  const [note, setNote] = useState('')
  useEffect(() => {
    const stops = [
      onSnapshot(doc(db, 'profiles', uid), (s) => setCard(s.exists() ? ({ id: uid, ...s.data() } as Card) : { id: uid }), () => setCard({ id: uid })),
      onSnapshot(doc(db, 'profiles', uid, 'shared', 'details'), (s) => setDetails((s.data() as Details) ?? null), () => setDetails(null)),
    ]
    if (viewer) stops.push(onSnapshot(doc(db, 'users', viewer, 'notes', uid), (s) => setNote((s.data()?.text as string) ?? ''), () => setNote('')))
    return () => stops.forEach((f) => f())
  }, [viewer, uid])
  return { card, details, note }
}

// "29 Nov" from "11-29"
export const fmtBirthday = (md?: string) => {
  if (!md || !/^\d{2}-\d{2}$/.test(md)) return ''
  return new Date(Date.UTC(2000, +md.slice(0, 2) - 1, +md.slice(3, 5))).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}
