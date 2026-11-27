import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'

let env: RulesTestEnvironment

const user = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } }).firestore()
const guest = (uid = 'guest') => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore()
const nobody = () => env.unauthenticatedContext().firestore()

const trip = (ownerId: string, extra: Record<string, unknown> = {}) => ({
  name: 'Test trip',
  startDate: '2027-04-01',
  endDate: '2027-04-10',
  timezone: 'Asia/Tokyo',
  ownerId,
  memberIds: [ownerId],
  inviteCode: `code-${ownerId}`,
  ...extra,
})

const idea = { title: 'Senso-ji', city: 'Tokyo', category: 'sight', priority: 'must', scheduledDay: null, order: 0, done: false, addedBy: 'alice', addedByName: 'Alice', createdAt: 1 }

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-tabi',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'trips', 'alice-trip'), trip('alice'))
    await setDoc(doc(db, 'invites', 'code-alice'), { tripId: 'alice-trip', tripName: 'Test trip', ownerId: 'alice' })
    await setDoc(doc(db, 'trips', 'alice-trip', 'ideas', 'i1'), idea)
    await setDoc(doc(db, 'trips', 'demo-japan'), trip('seed', { memberIds: [], demo: true, inviteCode: 'none' }))
    await setDoc(doc(db, 'trips', 'demo-japan', 'ideas', 'd1'), idea)
    await setDoc(doc(db, 'trips', 'demo-japan', 'members', 'seed'), { name: 'Mia' })
    await setDoc(doc(db, 'settings', 'plugins'), { aiKey: 'secret' })
    await setDoc(doc(db, 'settings', 'public'), { ai: true })
    await setDoc(doc(db, 'shares', 'tok'), { ownerId: 'alice', tripId: 'alice-trip', updatedAt: 1, data: {} })
  })
})

describe('signed out', () => {
  it('cannot read or create trips', async () => {
    await assertFails(getDoc(doc(nobody(), 'trips', 'alice-trip')))
    await assertFails(getDoc(doc(nobody(), 'trips', 'demo-japan')))
    await assertFails(setDoc(doc(nobody(), 'trips', 'x'), trip('alice')))
  })

  it('can open a share link but not list shares', async () => {
    await assertSucceeds(getDoc(doc(nobody(), 'shares', 'tok')))
    await assertFails(getDocs(collection(nobody(), 'shares')))
  })
})

describe('demo guest', () => {
  it('can read demo trips and their contents', async () => {
    const db = guest()
    await assertSucceeds(getDoc(doc(db, 'trips', 'demo-japan')))
    await assertSucceeds(getDocs(query(collection(db, 'trips'), where('demo', '==', true))))
    await assertSucceeds(getDocs(collection(db, 'trips', 'demo-japan', 'ideas')))
    await assertSucceeds(getDocs(collection(db, 'trips', 'demo-japan', 'members')))
  })

  it('cannot read anyone else\'s trip', async () => {
    await assertFails(getDoc(doc(guest(), 'trips', 'alice-trip')))
    await assertFails(getDocs(collection(guest(), 'trips', 'alice-trip', 'ideas')))
    await assertFails(getDocs(collection(guest(), 'trips')))
  })

  it('cannot write anywhere', async () => {
    const db = guest()
    await assertFails(setDoc(doc(db, 'trips', 'demo-japan', 'ideas', 'new'), idea))
    await assertFails(updateDoc(doc(db, 'trips', 'demo-japan', 'ideas', 'd1'), { done: true }))
    await assertFails(deleteDoc(doc(db, 'trips', 'demo-japan', 'ideas', 'd1')))
    await assertFails(updateDoc(doc(db, 'trips', 'demo-japan'), { name: 'Mine now' }))
    await assertFails(deleteDoc(doc(db, 'trips', 'demo-japan')))
    await assertFails(setDoc(doc(db, 'trips', 'guest-trip'), trip('guest')))
    await assertFails(setDoc(doc(db, 'users', 'guest'), { name: 'Guest' }))
    await assertFails(setDoc(doc(db, 'trips', 'demo-japan', 'members', 'guest'), { name: 'Guest' }))
  })

  it('cannot join a trip with its invite', async () => {
    await assertFails(updateDoc(doc(guest(), 'trips', 'alice-trip'), { memberIds: ['alice', 'guest'] }))
  })
})

describe('signed-in users', () => {
  it('user A cannot read or write user B\'s trip', async () => {
    const bob = user('bob')
    await assertFails(getDoc(doc(bob, 'trips', 'alice-trip')))
    await assertFails(getDocs(collection(bob, 'trips', 'alice-trip', 'ideas')))
    await assertFails(setDoc(doc(bob, 'trips', 'alice-trip', 'ideas', 'x'), idea))
    await assertFails(getDocs(collection(bob, 'trips')))
  })

  it('a member can read and edit their trip', async () => {
    const alice = user('alice')
    await assertSucceeds(getDoc(doc(alice, 'trips', 'alice-trip')))
    await assertSucceeds(getDocs(query(collection(alice, 'trips'), where('memberIds', 'array-contains', 'alice'))))
    await assertSucceeds(setDoc(doc(alice, 'trips', 'alice-trip', 'ideas', 'i2'), idea))
    await assertSucceeds(updateDoc(doc(alice, 'trips', 'alice-trip'), { name: 'Renamed' }))
  })

  it('can create a trip with its invite in one batch', async () => {
    const db = user('carol')
    const batch = writeBatch(db)
    batch.set(doc(db, 'trips', 'carol-trip'), trip('carol'))
    batch.set(doc(db, 'invites', 'code-carol'), { tripId: 'carol-trip', tripName: 'Test trip', ownerId: 'carol' })
    batch.set(doc(db, 'trips', 'carol-trip', 'ideas', 'c1'), idea)
    await assertSucceeds(batch.commit())
  })

  it('cannot create an invite for someone else\'s trip', async () => {
    await assertFails(setDoc(doc(user('bob'), 'invites', 'code-alice-2'), { tripId: 'alice-trip', tripName: 'x', ownerId: 'bob' }))
  })

  it('cannot mark a trip as a demo', async () => {
    await assertFails(setDoc(doc(user('carol'), 'trips', 'carol-trip'), trip('carol', { demo: true })))
    await assertFails(updateDoc(doc(user('alice'), 'trips', 'alice-trip'), { demo: true }))
  })

  it('cannot change owner or membership of a trip they are in', async () => {
    await assertFails(updateDoc(doc(user('alice'), 'trips', 'alice-trip'), { ownerId: 'bob' }))
    await assertFails(updateDoc(doc(user('alice'), 'trips', 'alice-trip'), { memberIds: ['alice', 'mallory'] }))
  })

  it('can join with the invite, adding only themselves', async () => {
    await assertSucceeds(updateDoc(doc(user('bob'), 'trips', 'alice-trip'), { memberIds: ['alice', 'bob'] }))
    await assertFails(updateDoc(doc(user('dave'), 'trips', 'alice-trip'), { memberIds: ['alice', 'bob', 'dave', 'eve'] }))
  })

  it('accepts a destination and currencies, and rejects bad ones', async () => {
    const alice = user('alice')
    await assertSucceeds(updateDoc(doc(alice, 'trips', 'alice-trip'), { country: 'TH', currency: 'THB', homeCurrency: 'AUD' }))
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { country: 'Thailand' }))
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { homeCurrency: 'dollars' }))
  })

  it('rejects oversized or overstuffed documents', async () => {
    const alice = user('alice')
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'ideas', 'big'), { ...idea, title: 'x'.repeat(301) }))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'ideas', 'big'), { ...idea, notes: 'x'.repeat(5001) }))
    const stuffed = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`f${i}`, i]))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'ideas', 'big'), { ...idea, ...stuffed }))
    await assertFails(setDoc(doc(alice, 'users', 'alice'), { name: 'Alice', email: 'a@example.com', admin: true }))
  })

  it('members save their own profile and can only nickname others', async () => {
    const alice = user('alice')
    await assertSucceeds(setDoc(doc(alice, 'trips', 'alice-trip', 'members', 'alice'), { name: 'Alice' }))
    await assertSucceeds(setDoc(doc(alice, 'trips', 'alice-trip', 'members', 'bob'), { nick: 'Bobby' }))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'members', 'bob'), { name: 'Not Bob' }))
  })

  it('the owner can delete the invite and the trip', async () => {
    const alice = user('alice')
    await assertSucceeds(deleteDoc(doc(alice, 'invites', 'code-alice')))
    await assertSucceeds(deleteDoc(doc(alice, 'trips', 'alice-trip')))
  })
})

describe('settings and everything else', () => {
  it('keeps plugin keys away from every client', async () => {
    await assertFails(getDoc(doc(user('alice'), 'settings', 'plugins')))
    await assertFails(setDoc(doc(user('alice'), 'settings', 'plugins'), { aiKey: 'mine' }))
    await assertSucceeds(getDoc(doc(user('alice'), 'settings', 'public')))
    await assertFails(setDoc(doc(user('alice'), 'settings', 'public'), { ai: false }))
  })

  it('denies collections the rules do not name', async () => {
    await assertFails(setDoc(doc(user('alice'), 'anything', 'x'), { a: 1 }))
    await assertFails(getDoc(doc(user('alice'), 'anything', 'x')))
  })
})
