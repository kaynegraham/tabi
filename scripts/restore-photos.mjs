// Puts photos saved by backup-photos.mjs back into Firestore. Only adds or fills in photos; nothing is deleted.
// Usage: FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/restore-photos.mjs <photo backup folder> --yes
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readServiceAccount } from './serviceAccount.mjs'

const dataUrl = (file) => `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`
const subdirs = (dir) => (existsSync(dir) ? readdirSync(dir) : [])

export async function restorePhotos(db, root, write = true) {
  let count = 0
  const set = (path, data) => (write ? db.doc(path).set(data, { merge: true }) : Promise.resolve())

  for (const trip of subdirs(join(root, 'photos'))) {
    const dir = join(root, 'photos', trip)
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const id = f.replace(/\.json$/, '')
      const meta = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      const full = join(dir, `${id}.jpg`)
      const thumb = join(dir, `${id}.thumb.jpg`)
      await set(`trips/${trip}/photos/${id}`, { ...meta, ...(existsSync(full) ? { src: dataUrl(full) } : {}), ...(existsSync(thumb) ? { thumb: dataUrl(thumb) } : {}) })
      count++
    }
  }

  for (const trip of subdirs(join(root, 'journal'))) {
    const dir = join(root, 'journal', trip)
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const id = f.replace(/\.json$/, '')
      const meta = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      const photos = Array.from({ length: meta.photoCount ?? 0 }, (_, n) => join(dir, `${id}-${n + 1}.jpg`)).filter(existsSync).map(dataUrl)
      const { photoCount: _n, ...rest } = meta
      await set(`trips/${trip}/journal/${id}`, { ...rest, photos })
      count++
    }
  }
  return count
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const root = process.argv[2]
  if (!root || !process.argv.includes('--yes')) {
    console.error('Usage: node scripts/restore-photos.mjs <photo backup folder> --yes')
    process.exit(1)
  }
  const { initializeApp, cert } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  initializeApp({ credential: cert(readServiceAccount()) })
  console.log(`Restored ${await restorePhotos(getFirestore(), root)} photo records`)
}
