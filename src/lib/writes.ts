import { deleteDoc as fsDeleteDoc, setDoc as fsSetDoc, updateDoc as fsUpdateDoc, writeBatch as fsWriteBatch, type Firestore } from 'firebase/firestore'
import { isDemo } from './demo'

// In the demo the database is offline for good, so a write is applied to the in-memory copy straight away but its promise
// would never settle. These wrappers settle it at once so sheets close and buttons stop spinning as they normally do.
const settle = <T,>(p: Promise<T>) => {
  if (!isDemo()) return p
  p.catch(() => {})
  return Promise.resolve() as Promise<T>
}

export const setDoc = ((...args: Parameters<typeof fsSetDoc>) => settle(fsSetDoc(...args))) as typeof fsSetDoc
export const updateDoc = ((...args: Parameters<typeof fsUpdateDoc>) => settle(fsUpdateDoc(...args))) as typeof fsUpdateDoc
export const deleteDoc = ((...args: Parameters<typeof fsDeleteDoc>) => settle(fsDeleteDoc(...args))) as typeof fsDeleteDoc
export function writeBatch(db: Firestore) {
  const batch = fsWriteBatch(db)
  const commit = batch.commit.bind(batch)
  batch.commit = () => settle(commit())
  return batch
}
