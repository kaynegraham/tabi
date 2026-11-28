import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { app } from './firebase'
import { useEmulators } from './config'

// Kept apart from the sign-in code so the login screen does not wait for the database to download.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
})

if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080)
