import { collection, doc, getDocs } from 'firebase/firestore'
import { deleteDoc } from './writes'
import { deleteUser } from 'firebase/auth'
import { auth } from '../firebase'
import { db } from '../store'
import { deleteTrip, leaveTrip } from './db'
import type { Trip } from '../types'

// Removes the person from every trip (deleting the ones nobody else is in), then their profile and sign-in.
export async function deleteAccount(uid: string, trips: Trip[]) {
  for (const t of trips) {
    if (t.memberIds.length <= 1) await deleteTrip(t)
    else {
      await deleteDoc(doc(db, 'trips', t.id, 'members', uid)).catch(() => {})
      await leaveTrip(t.id, uid)
    }
  }
  await deleteDoc(doc(db, 'profiles', uid, 'shared', 'details')).catch(() => {})
  await deleteDoc(doc(db, 'profiles', uid)).catch(() => {})
  for (const sub of ['following', 'notes']) {
    const docs = (await getDocs(collection(db, 'users', uid, sub)).catch(() => null))?.docs ?? []
    for (const d of docs) await deleteDoc(d.ref).catch(() => {})
  }
  await deleteDoc(doc(db, 'users', uid)).catch(() => {})
  await deleteUser(auth.currentUser!)
}
