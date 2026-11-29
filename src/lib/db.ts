import { arrayRemove, arrayUnion, collection, deleteField, doc, getDoc, getDocs } from 'firebase/firestore'
import { setDoc, updateDoc, deleteDoc, writeBatch } from './writes'
import type { User } from 'firebase/auth'
import { db } from '../store'
import { displayName } from '../auth'
import { inviteCode } from './ids'
import { addDays, diffDays } from './dates'
import type { Template } from './templates'
import { toast } from './toast'
import { deleteFiles } from './photoStore'
import type { CustomPhrase, Entry, Expense, Flight, Photo, Spot, Tip, Train, Idea, Stop, Trip } from '../types'

// Writes are not awaited: offline they only resolve once the server acknowledges,
// and the local cache already reflects them.
const fire = (p: Promise<unknown>) => {
  p.catch((e) => {
    console.error(e)
    toast(e?.code === 'permission-denied' ? "That didn't save. Something in it is too long or not allowed." : "That didn't save. Try again in a moment.", 'error')
  })
}

export type NewIdea = Omit<Idea, 'id' | 'addedBy' | 'addedByName' | 'createdAt' | 'done' | 'order' | 'scheduledDay'> &
  Partial<Pick<Idea, 'scheduledDay' | 'order'>>

const newIdeaRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'ideas'))
export const newStopRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'stops'))

const ideaData = (user: User, idea: NewIdea) => ({
  scheduledDay: null,
  order: 0,
  ...idea,
  addedBy: user.uid,
  addedByName: displayName(user),
  createdAt: Date.now(),
  done: false,
})

export function addIdea(tripId: string, user: User, idea: NewIdea) {
  const ref = newIdeaRef(tripId)
  fire(setDoc(ref, ideaData(user, idea)))
  return ref.id
}

export function editIdea(tripId: string, id: string, patch: Partial<Idea>) {
  fire(updateDoc(doc(db, 'trips', tripId, 'ideas', id), patch))
}

export function voteIdea(tripId: string, id: string, uid: string, value: 1 | -1 | null) {
  fire(updateDoc(doc(db, 'trips', tripId, 'ideas', id), { [`votes.${uid}`]: value === null ? deleteField() : value }))
}

export function removeIdea(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'ideas', id)))
}

export function scheduleIdea(tripId: string, id: string, day: string, order: number) {
  editIdea(tripId, id, { scheduledDay: day, order })
}

export function unscheduleIdea(tripId: string, id: string) {
  editIdea(tripId, id, { scheduledDay: null, scheduledTime: null, order: 0 })
}

export function reorderIdeas(tripId: string, ids: string[]) {
  const batch = writeBatch(db)
  ids.forEach((id, i) => batch.update(doc(db, 'trips', tripId, 'ideas', id), { order: i }))
  fire(batch.commit())
}

export function placeIdeas(tripId: string, day: string, ids: string[]) {
  const batch = writeBatch(db)
  ids.forEach((id, i) => batch.update(doc(db, 'trips', tripId, 'ideas', id), { scheduledDay: day, order: i }))
  fire(batch.commit())
}

export const newFlightRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'flights'))

export function saveFlight(tripId: string, id: string, flight: Omit<Flight, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'flights', id), flight, { merge: true }))
}

export function removeFlight(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'flights', id)))
}

export function saveStop(tripId: string, id: string, stop: Omit<Stop, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'stops', id), stop))
}

export function removeStop(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'stops', id)))
}

export type NewTrip = Pick<Trip, 'name' | 'startDate' | 'endDate' | 'timezone' | 'country' | 'currency' | 'homeCurrency'>

// Returns the new trip's id at once, and a promise that settles when the server has accepted it.
// A template adds its stops and ideas in the same batch, with the ideas spread over the trip's days.
export function createTrip(user: User, t: NewTrip, template?: Template) {
  const ref = doc(collection(db, 'trips'))
  const code = inviteCode()
  const batch = writeBatch(db)
  batch.set(ref, { ...t, ownerId: user.uid, memberIds: [user.uid], inviteCode: code })
  batch.set(doc(db, 'invites', code), { tripId: ref.id, tripName: t.name, ownerId: user.uid })
  if (template) {
    const day = (n: number) => addDays(t.startDate, n)
    for (const s of template.stops) batch.set(doc(collection(db, 'trips', ref.id, 'stops')), { city: s.city, startDate: day(s.from), endDate: day(s.to) })
    template.ideas.forEach((idea, order) => {
      const { day: d, priority, ...rest } = idea
      batch.set(doc(collection(db, 'trips', ref.id, 'ideas')), {
        ...ideaData(user, { ...rest, priority: priority ?? 'keen' }),
        scheduledDay: d !== undefined && d < diffDays(t.startDate, t.endDate) + 1 ? day(d) : null,
        order,
      })
    })
  }
  return { id: ref.id, committed: batch.commit() }
}

const SUBCOLLECTIONS = ['ideas', 'stops', 'flights', 'expenses', 'journal', 'packing', 'photos', 'spots', 'trains', 'phrases', 'tips', 'members']

// The app cannot delete a collection in one call, so the trip's documents go first and the trip itself last.
export async function deleteTrip(trip: { id: string; inviteCode: string; shareToken?: string }) {
  // while the trip still exists, so the server can confirm the caller belongs to it
  await deleteFiles(trip.id)
  for (const name of SUBCOLLECTIONS) {
    const docs = (await getDocs(collection(db, 'trips', trip.id, name))).docs
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db)
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
      await batch.commit()
    }
  }
  if (trip.shareToken) await deleteDoc(doc(db, 'shares', trip.shareToken)).catch(() => {})
  await deleteDoc(doc(db, 'trips', trip.id))
  // the invite link stops working once the trip is gone
  await deleteDoc(doc(db, 'invites', trip.inviteCode)).catch(() => {})
}

export const leaveTrip = (tripId: string, uid: string) => updateDoc(doc(db, 'trips', tripId), { memberIds: arrayRemove(uid) })

export async function publishShare(trip: { id: string; shareToken?: string }, ownerId: string, data: unknown) {
  const token = trip.shareToken ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  await setDoc(doc(db, 'shares', token), { ownerId, tripId: trip.id, updatedAt: Date.now(), data })
  if (!trip.shareToken) await updateDoc(doc(db, 'trips', trip.id), { shareToken: token })
  return token
}

export async function revokeShare(trip: { id: string; shareToken?: string }) {
  if (trip.shareToken) await deleteDoc(doc(db, 'shares', trip.shareToken))
  await updateDoc(doc(db, 'trips', trip.id), { shareToken: deleteField() })
}

export async function lookupInvite(code: string) {
  const snap = await getDoc(doc(db, 'invites', code))
  return snap.exists() ? (snap.data() as { tripId: string; tripName: string }) : null
}

export function joinTrip(tripId: string, uid: string) {
  return updateDoc(doc(db, 'trips', tripId), { memberIds: arrayUnion(uid) })
}

export const saveMember = (tripId: string, uid: string, name: string) => fire(setDoc(doc(db, 'trips', tripId, 'members', uid), { name }, { merge: true }))

// An empty nickname clears it.
export const renameMember = (tripId: string, uid: string, nick: string) => fire(setDoc(doc(db, 'trips', tripId, 'members', uid), { nick: nick.trim() ? nick.trim() : deleteField() }, { merge: true }))

export const newExpenseRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'expenses'))
export function saveExpense(tripId: string, id: string, e: Omit<Expense, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'expenses', id), e))
}
export function removeExpense(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'expenses', id)))
}

export const entryId = (day: string, uid: string) => `${day}_${uid}`
export function saveEntry(tripId: string, e: Omit<Entry, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'journal', entryId(e.day, e.authorId)), e))
}
export function removeEntry(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'journal', id)))
}

export function addPackItems(tripId: string, items: { text: string; group: string }[]) {
  const batch = writeBatch(db)
  items.forEach((it, n) => batch.set(doc(collection(db, 'trips', tripId, 'packing')), { ...it, doneBy: [], createdAt: Date.now() + n }))
  fire(batch.commit())
}
export function tickPackItem(tripId: string, id: string, uid: string, on: boolean) {
  fire(updateDoc(doc(db, 'trips', tripId, 'packing', id), { doneBy: on ? arrayUnion(uid) : arrayRemove(uid) }))
}
export function removePackItem(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'packing', id)))
}

export function setTripCurrencies(tripId: string, currency: string, homeCurrency: string) {
  fire(updateDoc(doc(db, 'trips', tripId), { currency, homeCurrency }))
}

export function setBudget(tripId: string, budgetAud: number | null) {
  fire(updateDoc(doc(db, 'trips', tripId), { budgetAud: budgetAud ?? deleteField() }))
}

export const newPhotoRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'photos'))
export function savePhoto(tripId: string, id: string, p: Omit<Photo, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'photos', id), p))
}
export function editPhoto(tripId: string, id: string, patch: Partial<Photo>) {
  fire(updateDoc(doc(db, 'trips', tripId, 'photos', id), patch))
}
// Moves photos into categories. Batched, so hundreds go in a few writes.
// Takes a wrong location off photos, or marks it as checked so Tabi stops asking.
export function clearPhotoPlaces(tripId: string, ids: string[]) {
  const batch = writeBatch(db)
  for (const id of ids) batch.update(doc(db, 'trips', tripId, 'photos', id), { lat: deleteField(), lon: deleteField(), locSource: deleteField(), placeChecked: true })
  fire(batch.commit())
}
export function keepPhotoPlaces(tripId: string, ids: string[]) {
  const batch = writeBatch(db)
  for (const id of ids) batch.update(doc(db, 'trips', tripId, 'photos', id), { placeChecked: true })
  fire(batch.commit())
}
export function setCategories(tripId: string, moves: [string, string][]) {
  for (let i = 0; i < moves.length; i += 400) {
    const batch = writeBatch(db)
    moves.slice(i, i + 400).forEach(([id, category]) => batch.update(doc(db, 'trips', tripId, 'photos', id), { category }))
    fire(batch.commit())
  }
}
// Hearts or un-hearts photos. Batched.
export function setFavs(tripId: string, ids: string[], on: boolean) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    ids.slice(i, i + 400).forEach((id) => batch.update(doc(db, 'trips', tripId, 'photos', id), { fav: on ? true : deleteField() }))
    fire(batch.commit())
  }
}
// Removes photos' records. Batched.
export function removePhotos(tripId: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    ids.slice(i, i + 400).forEach((id) => batch.delete(doc(db, 'trips', tripId, 'photos', id)))
    fire(batch.commit())
  }
}
// Marks photos as undated (their camera date was wrong) or restores the date. Batched, so hundreds go in a few writes.
export function setUndated(tripId: string, ids: string[], undated: boolean) {
  for (let i = 0; i < ids.length; i += 400) {
    const batch = writeBatch(db)
    ids.slice(i, i + 400).forEach((id) => batch.update(doc(db, 'trips', tripId, 'photos', id), { undated: undated ? true : deleteField() }))
    fire(batch.commit())
  }
}
export function removePhoto(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'photos', id)))
}

export const newSpotRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'spots'))
export function saveSpot(tripId: string, id: string, s: Omit<Spot, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'spots', id), s))
}
export function removeSpot(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'spots', id)))
}

// Saves new trip details. With a shift, everything planned on a date moves by that many days, so changing the
// start date does not leave the plan behind.
export function updateTrip(tripId: string, patch: Partial<Pick<Trip, 'name' | 'startDate' | 'endDate' | 'timezone' | 'country' | 'countries' | 'currency'>>, shift?: { days: number; ideas: Idea[]; stops: Stop[] }) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'trips', tripId), patch)
  if (shift && shift.days !== 0) {
    for (const i of shift.ideas) if (i.scheduledDay) batch.update(doc(db, 'trips', tripId, 'ideas', i.id), { scheduledDay: addDays(i.scheduledDay, shift.days) })
    for (const s of shift.stops) batch.update(doc(db, 'trips', tripId, 'stops', s.id), { startDate: addDays(s.startDate, shift.days), endDate: addDays(s.endDate, shift.days) })
  }
  fire(batch.commit())
}

export const newTipRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'tips'))
export function saveTip(tripId: string, id: string, t: Omit<Tip, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'tips', id), t))
}
export function removeTip(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'tips', id)))
}
export function addTips(tripId: string, user: User, tips: { title: string; body: string; category: string; link?: string }[]) {
  const batch = writeBatch(db)
  tips.forEach((t, n) => batch.set(doc(collection(db, 'trips', tripId, 'tips')), { ...t, addedBy: user.uid, addedByName: displayName(user), createdAt: Date.now() + n }))
  fire(batch.commit())
}

export const newTrainRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'trains'))
export function saveTrain(tripId: string, id: string, t: Omit<Train, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'trains', id), t))
}
export function removeTrain(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'trains', id)))
}

export const newPhraseRef = (tripId: string) => doc(collection(db, 'trips', tripId, 'phrases'))
export function savePhrase(tripId: string, id: string, p: Omit<CustomPhrase, 'id'>) {
  fire(setDoc(doc(db, 'trips', tripId, 'phrases', id), p))
}
export function removePhrase(tripId: string, id: string) {
  fire(deleteDoc(doc(db, 'trips', tripId, 'phrases', id)))
}

export function editPackItem(tripId: string, id: string, patch: { text: string; group: string }) {
  fire(updateDoc(doc(db, 'trips', tripId, 'packing', id), patch))
}

export function saveDayNote(tripId: string, day: string, text: string) {
  fire(updateDoc(doc(db, 'trips', tripId), { [`dayNotes.${day}`]: text.trim() ? text.trim() : deleteField() }))
}

export function saveLastTrain(tripId: string, time: string) {
  fire(updateDoc(doc(db, 'trips', tripId), { lastTrain: time || deleteField() }))
}

export const shareLocation = (tripId: string, uid: string, lat: number, lon: number) =>
  fire(setDoc(doc(db, 'trips', tripId, 'members', uid), { lat, lon, seenAt: Date.now() }, { merge: true }))
export const stopSharingLocation = (tripId: string, uid: string) =>
  fire(setDoc(doc(db, 'trips', tripId, 'members', uid), { lat: deleteField(), lon: deleteField(), seenAt: deleteField() }, { merge: true }))

export function clearPin(tripId: string, id: string) {
  fire(updateDoc(doc(db, 'trips', tripId, 'ideas', id), { lat: deleteField(), lon: deleteField() }))
}
