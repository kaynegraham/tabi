import { doc } from 'firebase/firestore'
import { deleteDoc } from './readOnly'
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
  await deleteDoc(doc(db, 'users', uid)).catch(() => {})
  await deleteUser(auth.currentUser!)
}
