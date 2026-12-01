import { useCallback, useEffect, useState } from 'react'
import { editPhoto } from './db'
import { prepare, sortAll } from './photoSort'
import { needsScan, sortPatch } from './photoSubjects'
import { toast } from './toast'
import type { Photo } from '../types'

// Runs the on-device sorter for this trip: photos someone added with "Sort for me" are sorted on the device that
// uploaded them, and "Sort my photos" re-sorts everything except the categories people picked by hand.
// one batch at a time for the whole app, so the Photos page and Best of never sort the same photos twice
const busy = { on: false }

export function usePhotoSorter(tripId: string, photos: Photo[], uid: string) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const run = useCallback(
    async (list: Photo[], announce: boolean) => {
      if (busy.on || !list.length) return
      busy.on = true
      setProgress({ done: 0, total: list.length })
      const started = Date.now()
      try {
        await prepare()
        const sorted = await sortAll(list, (p, g, done) => {
          // a category someone picked by hand stays; the quality rating is always refreshed
          editPhoto(tripId, p.id, p.categoryByHand ? { quality: g.quality, look: g.look } : { category: g.category, autoCategory: g.category, autoScore: g.score, autoSort: false, quality: g.quality, look: g.look })
          setProgress({ done, total: list.length })
        })
        if (announce) toast(`Sorted ${sorted} ${sorted === 1 ? 'photo' : 'photos'}`)
      } catch {
        toast('Could not load the photo scanner. Check your connection, then try again.', 'error')
      }
      busy.on = false
      setProgress(null)
      setRounds((n) => n + 1)
    },
    [tripId],
  )

  useEffect(() => {
    const waiting = photos.filter((p) => p.autoSort && p.uploaderId === uid && p.thumb)
    if (waiting.length) run(waiting, false)
  }, [photos, uid, run, rounds])

  const sortEverything = () => run(photos.filter((p) => !p.video && p.category !== 'RAW' && p.category !== 'Videos' && p.thumb), true)
  // only the photos not rated yet, for picking the best ones
  const rateMissing = () => run(photos.filter((p) => !p.video && p.thumb && p.quality === undefined), true)

  return { progress, sortEverything, rateMissing }
}
