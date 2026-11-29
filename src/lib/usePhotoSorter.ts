import { useCallback, useEffect, useRef, useState } from 'react'
import { editPhoto } from './db'
import { prepare, sortAll } from './photoSort'
import { toast } from './toast'
import type { Photo } from '../types'

// Runs the on-device sorter for this trip: photos someone added with "Sort for me" are sorted on the device that
// uploaded them, and "Sort my photos" re-sorts everything except the categories people picked by hand.
export function usePhotoSorter(tripId: string, photos: Photo[], uid: string) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const busy = useRef(false)

  const run = useCallback(
    async (list: Photo[], announce: boolean) => {
      if (busy.current || !list.length) return
      busy.current = true
      setProgress({ done: 0, total: list.length })
      try {
        await prepare()
        const sorted = await sortAll(list, (p, g, done) => {
          editPhoto(tripId, p.id, { category: g.category, autoCategory: g.category, autoScore: g.score, autoSort: false })
          setProgress({ done, total: list.length })
        })
        if (announce) toast(`Sorted ${sorted} ${sorted === 1 ? 'photo' : 'photos'}`)
      } catch {
        toast('Could not load the photo sorter. Check your connection, then try again.', 'error')
      }
      busy.current = false
      setProgress(null)
    },
    [tripId],
  )

  useEffect(() => {
    const waiting = photos.filter((p) => p.autoSort && p.uploaderId === uid && p.thumb)
    if (waiting.length) run(waiting, false)
  }, [photos, uid, run])

  const sortEverything = () => run(photos.filter((p) => !p.categoryByHand && !p.video && p.category !== 'RAW' && p.category !== 'Videos' && p.thumb), true)

  return { progress, sortEverything }
}
