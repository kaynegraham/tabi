import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, disableNetwork, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { app } from './firebase'
import { plugins, useEmulators } from './config'
import { markDemo } from './lib/demo'

// Kept apart from the sign-in code so the login screen does not wait for the database to download.
export let db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
})

if (useEmulators) connectFirestoreEmulator(db, '127.0.0.1', 8080)

// The demo swaps in a database that only lives in this tab. It belongs to a project that does not exist and its network
// is off before it is first used, so nothing can reach the real project. Reloading the page throws it away.
export async function startDemo() {
  const local = initializeFirestore(initializeApp({ apiKey: 'demo', projectId: 'demo-tabi', appId: 'demo' }, 'demo'), {
    localCache: memoryLocalCache(),
    ignoreUndefinedProperties: true,
  })
  await disableNetwork(local)
  db = local
  markDemo()
  // the extras that need a server or a real account
  Object.assign(plugins, { ai: false, flights: false, photos: false, google: false, discover: false })
  const { seedDemo } = await import('./demo/seed')
  seedDemo(local)
}
