// Copies every photo (photo bank and trip log) out of Firestore into real image files, so they live somewhere
// other than the database. Safe to run repeatedly: images that are already there are skipped, and photos that were
// deleted in the app are kept, because this is the copy to fall back on.
// Usage: FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/backup-photos.mjs <output folder>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const decode = (url) => Buffer.from(String(url).replace(/^data:[^;]+;base64,/, ''), 'base64')

function writeIfChanged(file, text) {
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return false
  writeFileSync(file, text)
  return true
}

function writeOnce(file, bytes) {
  if (existsSync(file)) return false
  writeFileSync(file, bytes)
  return true
}

export async function backupPhotos(db, out) {
  let added = 0
  let total = 0
  for (const trip of (await db.collection('trips').get()).docs) {
    const photos = join(out, 'photos', trip.id)
    const journal = join(out, 'journal', trip.id)
    mkdirSync(photos, { recursive: true })
    mkdirSync(journal, { recursive: true })

    for (const doc of (await trip.ref.collection('photos').get()).docs) {
      const { src, thumb, ...meta } = doc.data()
      total++
      if (src && writeOnce(join(photos, `${doc.id}.jpg`), decode(src))) added++
      if (thumb) writeOnce(join(photos, `${doc.id}.thumb.jpg`), decode(thumb))
      writeIfChanged(join(photos, `${doc.id}.json`), JSON.stringify(meta, null, 2) + '\n')
    }

    for (const doc of (await trip.ref.collection('journal').get()).docs) {
      const { photos: images = [], ...meta } = doc.data()
      if (images.length === 0) continue
      total += images.length
      images.forEach((img, n) => writeOnce(join(journal, `${doc.id}-${n + 1}.jpg`), decode(img)) && added++)
      writeIfChanged(join(journal, `${doc.id}.json`), JSON.stringify({ ...meta, photoCount: images.length }, null, 2) + '\n')
    }
  }
  return { added, total }
}

async function main() {
  const out = process.argv[2]
  if (!out) throw new Error('Usage: node scripts/backup-photos.mjs <output folder>')
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set')
  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  initializeApp({ credential: cert(JSON.parse(raw)) })
  const { added, total } = await backupPhotos(getFirestore(), out)
  console.log(`Photos in the database: ${total}. New files saved: ${added}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
