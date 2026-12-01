import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrip } from '../trip'
import { fmtLong, fmtRange } from '../lib/dates'
import { PICK_FILTERS, statsOf, topPicks } from '../lib/bestOf'
import { usePhotoSorter } from '../lib/usePhotoSorter'
import { useAuth } from '../auth'
import { sharePoster } from '../lib/poster'
import { setFavs } from '../lib/db'
import { toast } from '../lib/toast'
import Icon from './Icon'
import PhotoViewer from './PhotoViewer'
import Slideshow from './Slideshow'
import type { Photo } from '../types'

const SIZES = [6, 9, 12, 15] as const

// The trip's top picks, chosen for you: hearted photos first, then the best of each day. Swap any you do not like, then make a poster.
export default function BestOf({ photos, start = '', onClose }: { photos: Photo[]; start?: string; onClose: () => void }) {
  const { trip } = useTrip()
  const [n, setN] = useState<number>(9)
  const [seed, setSeed] = useState(0)
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<number | null>(null)
  const [play, setPlay] = useState(false)
  const [making, setMaking] = useState(false)

  const { user } = useAuth()
  const sorter = usePhotoSorter(trip.id, photos, user!.uid)
  const [only, setOnly] = useState('')
  const filter = PICK_FILTERS.find((f) => f.id === only)
  const pool = useMemo(() => (filter ? photos.filter((p) => filter.categories.includes(p.category)) : photos), [photos, filter])
  const unrated = photos.filter((p) => !p.video && p.thumb && p.quality === undefined).length
  const picks = useMemo(() => topPicks(pool, n, seed, skip), [pool, n, seed, skip])
  const stats = useMemo(() => statsOf(photos), [photos])

  const poster = async () => {
    setMaking(true)
    try {
      const days = picks.map((p) => p.day).sort()
      await sharePoster(trip.id, trip.name, days.length ? fmtRange(days[0], days[days.length - 1]) : '', picks, `${trip.name}-best-of`)
    } catch {
      toast('Could not make the poster', 'error')
    }
    setMaking(false)
  }

  const stat = (label: string, value: string | number) => (
    <div className="rounded-2xl bg-white/10 px-3 py-2 text-center">
      <div className="text-lg font-semibold">{value}</div>
      <div className="text-[11px] tracking-wide uppercase opacity-60">{label}</div>
    </div>
  )

  return createPortal(
    <div className="fixed inset-0 z-[65] flex flex-col overflow-y-auto bg-black text-white">
      <div className="mx-auto w-full max-w-3xl px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 py-2">
          <button className="btn btn-icon btn-sm bg-white/15" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-4 w-4" />
          </button>
          <h2 className="display flex-1 text-2xl font-semibold">★ Best of {trip.name}</h2>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-2">
          {stat('Photos', stats.photos.toLocaleString())}
          {stat('Videos', stats.videos.toLocaleString())}
          {stat('Days', stats.days)}
          {stat('Places', stats.places)}
        </div>
        {stats.busiest && (
          <p className="mt-2 text-sm opacity-70">
            Busiest day: {fmtLong(stats.busiest.day)}, {stats.busiest.count.toLocaleString()} photos.{stats.device ? ` Most shots: ${stats.device}.` : ''}
          </p>
        )}

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="What the picks are of">
          {[{ id: '', label: 'Everything', categories: [] as string[] }, ...PICK_FILTERS].map((f) => {
            const count = f.id ? photos.filter((p) => f.categories.includes(p.category)).length : photos.length
            if (f.id && !count) return null
            return (
              <button key={f.id} className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${only === f.id ? 'bg-white text-black' : 'bg-white/10'}`} aria-pressed={only === f.id} onClick={() => (setOnly(f.id), setSkip(new Set()))}>
                {f.label} <span className="opacity-60">{count.toLocaleString()}</span>
              </button>
            )
          })}
        </div>
        {unrated > 0 && (
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-sm">
            <span className="min-w-0 flex-1">
              {sorter.progress
                ? `Rating photos: ${sorter.progress.done.toLocaleString()} of ${sorter.progress.total.toLocaleString()}`
                : `${unrated.toLocaleString()} ${unrated === 1 ? 'photo has' : 'photos have'} not been rated yet. Rating them on this device finds the sharpest, best lit shots and the right category, and skips near-duplicates.`}
            </span>
            {!sorter.progress && (
              <button className="btn btn-sm shrink-0 bg-white text-black" onClick={sorter.rateMissing}>
                Rate them
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-white/10 p-1">
            {SIZES.map((s) => (
              <button key={s} className={`min-h-10 min-w-11 rounded-xl text-sm font-semibold ${n === s ? 'bg-white/20' : 'opacity-60'}`} onClick={() => setN(s)}>
                {s}
              </button>
            ))}
          </div>
          <button className="btn btn-sm min-h-10 bg-white/15 text-white" onClick={() => (setSeed((v) => v + 1), setSkip(new Set()))}>
            🔀 Shuffle
          </button>
          <button className="btn btn-sm min-h-10 bg-white/15 text-white" disabled={!picks.length} onClick={() => setPlay(true)}>
            ▶ Play
          </button>
        </div>

        {picks.length === 0 ? (
          <p className="mt-10 text-center opacity-70">No photos with a date yet. Add some, or heart your favourites, and they will show up here.</p>
        ) : (
          <div className={`mt-4 grid gap-2 ${n <= 6 ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {picks.map((p, k) => (
              <div key={p.id} className="group relative aspect-square overflow-hidden rounded-2xl bg-white/10">
                <button className="h-full w-full" onClick={() => setOpen(k)}>
                  {p.thumb && <img src={p.thumb} alt={p.caption} className="h-full w-full object-cover" />}
                </button>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-xs">{p.caption || p.place || p.city}</div>
                <button
                  className={`absolute top-1.5 left-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-lg ${p.fav ? 'text-rose-400' : 'text-white'}`}
                  aria-label={p.fav ? 'Remove from favourites' : 'Add to favourites'}
                  onClick={() => setFavs(trip.id, [p.id], !p.fav)}
                >
                  {p.fav ? '♥' : '♡'}
                </button>
                <button className="absolute top-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/50" aria-label="Swap for another" onClick={() => setSkip((s) => new Set(s).add(p.id))}>
                  <Icon name="swap" className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black via-black/90 to-transparent px-4 pt-6 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <button className="btn btn-primary mx-auto flex min-h-12 w-full max-w-md" disabled={making || !picks.length} onClick={poster}>
          {making ? 'Making the poster…' : 'Make a poster to share'}
        </button>
      </div>

      {open !== null && <PhotoViewer photos={picks} index={Math.min(open, picks.length - 1)} onIndex={setOpen} onClose={() => setOpen(null)} />}
      {play && <Slideshow photos={picks} onClose={() => setPlay(false)} />}
    </div>,
    document.body,
  )
}
