import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrip } from '../trip'
import { fmtLong } from '../lib/dates'
import { photoIcon } from '../lib/photoCategories'
import { viewUrl } from '../lib/photoStore'
import Icon from './Icon'
import type { Photo } from '../types'

const SECONDS = 4.5

// The photos one after another, full screen, slowly drifting. Tap to pause, swipe or use the arrows to move.
export default function Slideshow({ photos, onClose }: { photos: Photo[]; onClose: () => void }) {
  const { trip } = useTrip()
  const list = useMemo(() => photos.filter((p) => p.thumb || p.src || p.previewKey || p.key), [photos])
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [x0, setX0] = useState<number | null>(null)

  const go = (d: number) => setI((n) => (n + d + list.length) % list.length)

  useEffect(() => {
    for (const p of [list[i], list[(i + 1) % list.length]]) {
      if (p && !urls[p.id]) viewUrl(trip.id, p).then((u) => setUrls((m) => ({ ...m, [p.id]: u }))).catch(() => {})
    }
  }, [i, list, trip.id, urls])

  useEffect(() => {
    if (!playing || list.length < 2) return
    const t = setTimeout(() => go(1), SECONDS * 1000)
    return () => clearTimeout(t)
  }, [i, playing, list.length])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === ' ') setPlaying((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [list.length])

  const p = list[i]
  if (!p) return null
  const src = urls[p.id] ?? p.thumb

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex select-none flex-col bg-black text-white"
      onClick={() => setPlaying((v) => !v)}
      onTouchStart={(e) => setX0(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (x0 === null) return
        const dx = e.changedTouches[0].clientX - x0
        setX0(null)
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
      }}
    >
      <div className="absolute inset-x-0 top-0 z-10 flex gap-1 px-3 pt-[calc(0.6rem+env(safe-area-inset-top))]" aria-hidden>
        {list.length <= 40 ? (
          list.map((q, n) => <span key={q.id} className={`h-0.5 flex-1 rounded-full ${n < i ? 'bg-white' : n === i ? 'bg-white/90' : 'bg-white/30'}`} />)
        ) : (
          <span className="h-0.5 flex-1 rounded-full bg-white/30">
            <span className="block h-full rounded-full bg-white" style={{ width: `${((i + 1) / list.length) * 100}%` }} />
          </span>
        )}
      </div>

      <div className="relative flex-1 overflow-hidden">
        <img key={p.id} src={src} alt={p.caption} className="absolute inset-0 h-full w-full animate-[fade-in_.7s_ease-out] object-contain" style={playing ? { animation: `fade-in .7s ease-out, kenburns ${SECONDS + 1}s ease-out forwards` } : undefined} />
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pt-16 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <p className="display text-2xl font-semibold">{p.undated ? 'Date unknown' : fmtLong(p.day)}</p>
        <p className="text-sm opacity-80">
          {[p.city, p.place, photoIcon(p.category) + ' ' + p.category].filter(Boolean).join(' · ')}
          {` · ${i + 1} of ${list.length}`}
        </p>
        {p.caption && <p className="mt-1 text-sm opacity-90">{p.caption}</p>}
        {!playing && <p className="mt-2 text-xs opacity-60">Paused. Tap to carry on.</p>}
      </div>

      <button className="btn btn-icon btn-sm absolute top-[calc(1.6rem+env(safe-area-inset-top))] right-3 z-20 bg-white/15" onClick={(e) => (e.stopPropagation(), onClose())} aria-label="Close">
        <Icon name="close" className="h-4 w-4" />
      </button>
    </div>,
    document.body,
  )
}
