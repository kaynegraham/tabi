import { useCallback, useEffect, useState } from 'react'
import { editPhoto } from './db'
import { prepare, sortAll } from './photoSort'
import { needsScan, sortPatch } from './photoSubjects'
import { toast } from './toast'
import type { Photo } from '../types'

export interface ScanProgress {
  done: number
  total: number
  // rough minutes left, once a few photos have been timed
  minutesLeft?: number
}

// One scan at a time for the whole app, so the Photos page and the post picker never scan the same photos twice.
const state = { busy: false, stop: false }

// Finds what is in this trip's photos on the device. Photos added with "Sort for me" are scanned on the device that
// uploaded them; "Start" scans everything not scanned yet, so stopping and starting again carries on where it left off.
export function usePhotoSorter(tripId: string, photos: Photo[], uid: string) {
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  // bumped when a scan ends, so photos that arrived while it ran get their turn
  const [rounds, setRounds] = useState(0)

  const run = useCallback(
    async (list: Photo[], announce: boolean) => {
      if (state.busy || !list.length) return
      state.busy = true
      state.stop = false
      setProgress({ done: 0, total: list.length })
      const started = Date.now()
      try {
        await prepare()
        let done = 0
        await sortAll(
          list,
          (p, g, n) => {
            editPhoto(tripId, p.id, sortPatch(p, g))
            done = n
            const each = (Date.now() - started) / n
            setProgress({ done: n, total: list.length, minutesLeft: n >= 5 ? Math.max(1, Math.round((each * (list.length - n)) / 60_000)) : undefined })
          },
          () => state.stop,
        )
        if (announce) toast(state.stop ? `Paused after ${done.toLocaleString()} photos. Start again to carry on.` : `Scanned ${done.toLocaleString()} ${done === 1 ? 'photo' : 'photos'}`)
      } catch {
        toast('Could not load the photo scanner. Check your connection, then try again.', 'error')
      }
      state.busy = false
      setProgress(null)
      setRounds((n) => n + 1)
    },
    [tripId],
  )

  useEffect(() => {
    const waiting = photos.filter((p) => p.autoSort && p.uploaderId === uid && p.thumb)
    if (waiting.length) run(waiting, false)
  }, [photos, uid, run, rounds])

  const unscanned = photos.filter(needsScan)
  const scan = () => run(unscanned, true)
  const stop = () => {
    state.stop = true
  }

  return { progress, unscanned: unscanned.length, scan, stop }
}
