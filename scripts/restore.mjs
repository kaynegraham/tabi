// Writes a backup made by backup.mjs back into Firestore. Existing documents with the same path are overwritten.
// Usage: FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/restore.mjs backup.json --yes
import { readFileSync } from 'node:fs'
import { readServiceAccount } from './serviceAccount.mjs'

const file = process.argv[2]
if (!file || !process.argv.includes('--yes')) {
  console.error('Usage: node scripts/restore.mjs backup.json --yes   (overwrites documents with the same path)')
  process.exit(1)
}

const { initializeApp, cert } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
initializeApp({ credential: cert(readServiceAccount()) })
const db = getFirestore()
const writer = db.bulkWriter()

let count = 0
const write = (collections, base) => {
  for (const [col, docs] of Object.entries(collections)) {
    for (const [id, doc] of Object.entries(docs)) {
      // a document saved without its images is merged in, so the images already in the database are kept
      if (doc.imagesOmitted) writer.set(db.doc(`${base}${col}/${id}`), doc.data, { merge: true })
      else writer.set(db.doc(`${base}${col}/${id}`), doc.data)
      count++
      write(doc.collections, `${base}${col}/${id}/`)
    }
  }
}

write(JSON.parse(readFileSync(file, 'utf8')).collections, '')
await writer.close()
console.log(`Restored ${count} documents`)
