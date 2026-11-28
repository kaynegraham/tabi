// Dumps every Firestore document (including subcollections) to one JSON file.
// Usage: FIREBASE_SERVICE_ACCOUNT='<service account json>' node scripts/backup.mjs backup.json
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const countDocs = (collections) =>
  Object.values(collections).reduce((n, docs) => n + Object.values(docs).reduce((m, d) => m + 1 + countDocs(d.collections), 0), 0)

// Documents per collection path, e.g. { trips: 2, 'trips/ideas': 40 }, so a restore can be compared with what was there.
export function rowCounts(collections, prefix = '', acc = {}) {
  for (const [col, docs] of Object.entries(collections)) {
    const path = prefix + col
    acc[path] = (acc[path] ?? 0) + Object.keys(docs).length
    for (const d of Object.values(docs)) rowCounts(d.collections, `${path}/`, acc)
  }
  return acc
}

// Photo image data is by far the biggest part of the database. Most backups leave it out and flag the document
// instead (restore.mjs then merges rather than overwrites, so a restore never wipes the images that are still there).
const IMAGE_FIELDS = { photos: ['src', 'thumb'], journal: ['photos'], spots: ['thumb'] }

function withoutImages(col, data) {
  const fields = IMAGE_FIELDS[col]
  if (!fields) return { data }
  const copy = { ...data }
  for (const f of fields) delete copy[f]
  return { data: copy, imagesOmitted: true }
}

export async function dump(parent, images = true) {
  const out = {}
  for (const col of await parent.listCollections()) {
    const snap = await col.get()
    out[col.id] = {}
    for (const doc of snap.docs) {
      const entry = images ? { data: doc.data() } : withoutImages(col.id, doc.data())
      out[col.id][doc.id] = { ...entry, collections: await dump(doc.ref, images) }
    }
  }
  return out
}

async function main() {
  const file = process.argv[2] ?? 'backup.json'
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set')
  const account = JSON.parse(raw)

  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  initializeApp({ credential: cert(account) })

  const images = process.env.BACKUP_IMAGES !== 'false'
  const collections = await dump(getFirestore(), images)
  const docs = countDocs(collections)
  console.log(`Project: ${account.project_id}`)
  // an empty export is worse than none, because it gets mistaken for a backup
  if (docs === 0) throw new Error(`No documents in project ${account.project_id}. Is FIREBASE_SERVICE_ACCOUNT the key for your live project?`)
  writeFileSync(file, JSON.stringify({ exportedAt: new Date().toISOString(), projectId: account.project_id, images, collections }))
  const counts = Object.entries(rowCounts(collections)).sort().map(([k, v]) => `${k}: ${v}`)
  writeFileSync(`${file}.counts.txt`, counts.join('\n') + '\n')
  console.log(`Backed up ${docs} documents to ${file} (${images ? 'with' : 'without'} photo images)`)
  console.log(counts.join('\n'))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
