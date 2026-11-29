import { useEffect, useRef, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../store'
import type { Photo } from '../types'
import { realGps } from './photoPlace'

// Photos carry their image data, so they are only listened to on the screens that show them.
export function usePhotos(tripId: string, enabled = true) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [ready, setReady] = useState(false)
  // Photos that did not change keep the same object from one update to the next, so the grid only redraws the ones that did
  const known = useRef(new Map<string, Photo>())
  useEffect(() => {
    if (!enabled) return
    known.current = new Map()
    return onSnapshot(
      collection(db, 'trips', tripId, 'photos'),
      (snap) => {
        for (const c of snap.docChanges()) {
          if (c.type === 'removed') known.current.delete(c.doc.id)
          else {
            const p = { id: c.doc.id, ...c.doc.data() } as Photo
            // a 0, 0 location is a camera with no GPS fix: keep it out of maps and distances, but remember it was there
            known.current.set(c.doc.id, p.lat !== undefined && !realGps(p.lat, p.lon) ? { ...p, lat: undefined, lon: undefined, noFix: true } : p)
          }
        }
        setPhotos([...known.current.values()].sort((a, b) => b.takenAt - a.takenAt))
        setReady(true)
      },
      () => setReady(true),
    )
  }, [tripId, enabled])
  return { photos, ready }
}
