import { useMemo } from 'react'
import Sheet from './Sheet'
import { useTrip } from '../trip'
import { findCleanup } from '../lib/cleanup'
import { removePhotos } from '../lib/db'
import { deleteFiles } from '../lib/photoStore'
import { toast } from '../lib/toast'
import type { Photo } from '../types'

const size = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`)

export default function PhotoCleanup({ photos, onClose }: { photos: Photo[]; onClose: () => void }) {
  const { trip } = useTrip()
  const { exact, bursts } = useMemo(() => findCleanup(photos), [photos])
  const exactExtras = exact.flatMap((g) => g.extras)
  const burstExtras = bursts.flatMap((g) => g.extras)

  const clear = (list: Photo[], what: string) => {
    if (!list.length || !confirm(`Delete ${list.length.toLocaleString()} ${what}? The best of each stays. This cannot be undone.`)) return
    removePhotos(trip.id, list.map((p) => p.id))
    list.forEach((p) => p.key && deleteFiles(trip.id, p.id))
    toast(`Deleted ${list.length.toLocaleString()}`)
    onClose()
  }

  return (
    <Sheet title="Tidy up photos" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Same photo twice</h3>
          <p className="text-sm text-muted">
            {exactExtras.length
              ? `${exactExtras.length.toLocaleString()} extra copies of photos already in the trip (${size(exactExtras.reduce((n, p) => n + (p.bytes || 0), 0))}). Same moment, same size.`
              : 'No duplicates found.'}
          </p>
          {exactExtras.length > 0 && (
            <button className="btn min-h-12" onClick={() => clear(exactExtras, 'duplicate photos')}>
              Delete {exactExtras.length.toLocaleString()} copies
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Bursts</h3>
          <p className="text-sm text-muted">
            {burstExtras.length
              ? `${bursts.length.toLocaleString()} bursts of the same shot, ${burstExtras.length.toLocaleString()} spare frames (${size(burstExtras.reduce((n, p) => n + (p.bytes || 0), 0))}). Keeps your hearted one, otherwise the first.`
              : 'No bursts found.'}
          </p>
          {burstExtras.length > 0 && (
            <button className="btn min-h-12" onClick={() => clear(burstExtras, 'spare burst photos')}>
              Keep one of each burst
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
