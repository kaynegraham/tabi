import {
  deleteDoc as fsDeleteDoc,
  setDoc as fsSetDoc,
  updateDoc as fsUpdateDoc,
  writeBatch as fsWriteBatch,
  type Firestore,
} from 'firebase/firestore'
import { auth } from '../firebase'
import { toast } from './toast'

// Demo guests are signed in anonymously and can only look. The security rules refuse their writes anyway; these wrappers
// stop the write before Firestore applies it to the local cache, so the app never shows a change it would take back.
export const isReadOnly = () => Boolean(auth.currentUser?.isAnonymous)

export class ReadOnlyError extends Error {
  code = 'read-only'
  constructor() {
    super('The demo is read-only')
  }
}

// Background writes (cover photos, place images) fail quietly. A write made while handling a tap, key press or form
// change gets a message: window.event is only set inside those handlers, never in effects or timers.
const USER_EVENTS = new Set(['click', 'pointerup', 'pointerdown', 'keydown', 'change', 'input', 'submit', 'drop', 'touchend'])

let lastToast = 0
function block(): Promise<never> {
  const userDidIt = USER_EVENTS.has((window as Window & { event?: Event }).event?.type ?? '')
  if (userDidIt && Date.now() - lastToast > 2500) {
    lastToast = Date.now()
    toast('The demo is read-only. Self-host Tabi to plan your own trips.', 'error')
  }
  return Promise.reject(new ReadOnlyError())
}

export const setDoc = ((...args: Parameters<typeof fsSetDoc>) => (isReadOnly() ? block() : fsSetDoc(...args))) as typeof fsSetDoc
export const updateDoc = ((...args: Parameters<typeof fsUpdateDoc>) => (isReadOnly() ? block() : fsUpdateDoc(...args))) as typeof fsUpdateDoc
export const deleteDoc = ((...args: Parameters<typeof fsDeleteDoc>) => (isReadOnly() ? block() : fsDeleteDoc(...args))) as typeof fsDeleteDoc
export function writeBatch(db: Firestore) {
  const batch = fsWriteBatch(db)
  const commit = batch.commit.bind(batch)
  batch.commit = () => (isReadOnly() ? block() : commit())
  return batch
}
