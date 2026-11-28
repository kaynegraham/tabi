import { useEffect, useRef, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../store'
import type { Photo } from '../types'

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
          else known.current.set(c.doc.id, { id: c.doc.id, ...c.doc.data() } as Photo)
        }
        setPhotos([...known.current.values()].sort((a, b) => b.takenAt - a.takenAt))
        setReady(true)
      },
      () => setReady(true),
    )
  }, [tripId, enabled])
  return { photos, ready }
}
