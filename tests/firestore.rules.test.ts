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
    await setDoc(doc(db, 'settings', 'plugins'), { aiKey: 'secret' })
    await setDoc(doc(db, 'settings', 'public'), { ai: true })
    await setDoc(doc(db, 'shares', 'tok'), { ownerId: 'alice', tripId: 'alice-trip', updatedAt: 1, data: {} })
  })
})

describe('signed out', () => {
  it('cannot read or create trips', async () => {
    await assertFails(getDoc(doc(nobody(), 'trips', 'alice-trip')))
    await assertFails(setDoc(doc(nobody(), 'trips', 'x'), trip('alice')))
  })

  it('can open a share link but not list shares', async () => {
    await assertSucceeds(getDoc(doc(nobody(), 'shares', 'tok')))
    await assertFails(getDocs(collection(nobody(), 'shares')))
  })
})

describe('anonymous tokens', () => {
  it('can read and write nothing, even a trip that lists them', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'trips', 'anon-trip'), trip('alice', { memberIds: ['alice', 'guest'], inviteCode: 'none' }))
    })
    const db = guest()
    await assertFails(getDoc(doc(db, 'trips', 'anon-trip')))
    await assertFails(getDocs(collection(db, 'trips', 'anon-trip', 'ideas')))
    await assertFails(setDoc(doc(db, 'trips', 'anon-trip', 'ideas', 'new'), idea))
    await assertFails(setDoc(doc(db, 'trips', 'guest-trip'), trip('guest')))
    await assertFails(setDoc(doc(db, 'users', 'guest'), { name: 'Guest' }))
    await assertFails(updateDoc(doc(db, 'trips', 'alice-trip'), { memberIds: ['alice', 'guest'] }))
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

  it('rejects bad dates, amounts and budgets', async () => {
    const alice = user('alice')
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { endDate: '2027-03-01' }))
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { startDate: '1/4/2027' }))
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { budgetAud: -5 }))
    await assertSucceeds(updateDoc(doc(alice, 'trips', 'alice-trip'), { budgetAud: 5000, endDate: '2027-04-01' }))
    await assertSucceeds(updateDoc(doc(alice, 'trips', 'alice-trip'), { country: 'CN', countries: ['CN', 'JP'] }))
    await assertFails(updateDoc(doc(alice, 'trips', 'alice-trip'), { countries: Array.from({ length: 16 }, () => 'JP') }))
    const spend = { title: 'Ramen', amount: 1200, currency: 'JPY', paidBy: 'alice', split: ['alice'], date: '2027-04-02', createdAt: 1 }
    await assertSucceeds(setDoc(doc(alice, 'trips', 'alice-trip', 'expenses', 'e1'), spend))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'expenses', 'e2'), { ...spend, amount: -1 }))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'expenses', 'e3'), { ...spend, amount: 1e12 }))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'expenses', 'e4'), { ...spend, amount: '12' }))
    const stop = { city: 'Kyoto', startDate: '2027-04-03', endDate: '2027-04-05' }
    await assertSucceeds(setDoc(doc(alice, 'trips', 'alice-trip', 'stops', 's1'), stop))
    await assertFails(setDoc(doc(alice, 'trips', 'alice-trip', 'stops', 's2'), { ...stop, endDate: '2027-04-02' }))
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

describe('profiles and following', () => {
  it('anyone signed in sees the card, only you can change it', async () => {
    await assertSucceeds(setDoc(doc(user('alice'), 'profiles', 'alice'), { name: 'Alice', homeCity: 'Perth', style: ['Foodie'] }))
    await assertSucceeds(getDoc(doc(user('bob'), 'profiles', 'alice')))
    await assertFails(getDoc(doc(nobody(), 'profiles', 'alice')))
    await assertFails(setDoc(doc(user('bob'), 'profiles', 'alice'), { name: 'Not Alice' }))
    await assertFails(setDoc(doc(user('alice'), 'profiles', 'alice'), { name: 'Alice', secret: 'x' }))
  })

  it('shared details are only for the people you follow', async () => {
    const alice = user('alice')
    await assertSucceeds(setDoc(doc(alice, 'profiles', 'alice', 'shared', 'details'), { diet: 'Vegetarian', allergies: 'Peanuts' }))
    await assertFails(getDoc(doc(user('bob'), 'profiles', 'alice', 'shared', 'details')))
    await assertSucceeds(setDoc(doc(alice, 'users', 'alice', 'following', 'bob'), { name: 'Bob', since: 1 }))
    await assertSucceeds(getDoc(doc(user('bob'), 'profiles', 'alice', 'shared', 'details')))
    await assertFails(getDoc(doc(user('carol'), 'profiles', 'alice', 'shared', 'details')))
    await assertFails(setDoc(doc(alice, 'profiles', 'alice', 'shared', 'other'), { diet: 'x' }))
  })

  it('who you follow and your notes stay private', async () => {
    await assertSucceeds(setDoc(doc(user('alice'), 'users', 'alice', 'notes', 'bob'), { text: 'Hates early starts', updatedAt: 1 }))
    await assertFails(getDoc(doc(user('bob'), 'users', 'alice', 'notes', 'bob')))
    await assertFails(getDocs(collection(user('bob'), 'users', 'alice', 'following')))
    await assertFails(setDoc(doc(user('bob'), 'users', 'alice', 'following', 'bob'), { name: 'Bob', since: 1 }))
    await assertFails(setDoc(doc(user('alice'), 'users', 'alice', 'following', 'alice'), { name: 'Me', since: 1 }))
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
