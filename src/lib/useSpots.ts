import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../store'
import type { Spot } from '../types'

export function useSpots(tripId: string) {
  const [spots, setSpots] = useState<Spot[]>([])
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'trips', tripId, 'spots'),
        (snap) => setSpots(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Spot).sort((a, b) => b.takenAt - a.takenAt)),
        () => {},
      ),
    [tripId],
  )
  return spots
}
