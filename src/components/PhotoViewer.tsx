import { outOfTrip } from '../lib/photoDates'
import { LIMITS } from '../lib/validate'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTrip } from '../trip'
import { editPhoto, removePhoto, setUndated } from '../lib/db'
import { deleteFiles, originalDownload, videoUrl, viewBlob, viewUrl } from '../lib/photoStore'
import { PHOTO_CATEGORIES, photoIcon } from '../lib/photoCategories'
import { postcard, shareImage } from '../lib/cards'
import { toast } from '../lib/toast'
import Icon from './Icon'
import type { Photo } from '../types'

export default function PhotoViewer({ photos, index, onIndex, onClose }: { photos: Photo[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const { trip, people: members } = useTrip()
  const [editing, setEditing] = useState(false)
  const [making, setMaking] = useState(false)
  const touch = useRef<number | null>(null)
  const p = photos[index]
  const [full, setFull] = useState<{ id: string; url: string } | null>(null)
  const [movie, setMovie] = useState<{ id: string; url: string } | null>(null)

  // Photos kept in the bucket are shown from a short-lived link; the neighbours are fetched ahead so swiping is instant.
  useEffect(() => {
    if (!p) return
    let live = true
    viewUrl(trip.id, p).then((url) => live && setFull({ id: p.id, url }), () => live && setFull({ id: p.id, url: p.thumb }))
    if (p.video) videoUrl(trip.id, p).then((url) => live && setMovie({ id: p.id, url }), () => {})
    for (const near of [photos[index + 1], photos[index - 1]]) if (near && !near.src) viewUrl(trip.id, near).then((u) => Object.assign(new Image(), { src: u }), () => {})
    return () => {
      live = false
    }
  }, [p, index, photos, trip.id])

  const go = (d: number) => {
    const n = index + d
    if (n >= 0 && n < photos.length) onIndex(n)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  if (!p) return null
  const when = p.undated ? 'Unmarked (the camera date was wrong)' : outOfTrip(p, trip) ? 'Unmarked (taken outside the trip dates)' : new Date(p.takenAt).toLocaleString('en-AU', { timeZone: trip.timezone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  const who = members.find((m) => m.id === p.uploaderId)?.name ?? p.uploaderName

  return createPortal(
    <div className="fixed inset-0 z-[70] flex flex-col bg-black text-white" onTouchStart={(e) => (touch.current = e.touches[0].clientX)} onTouchEnd={(e) => {
      if (touch.current === null) return
      const dx = e.changedTouches[0].clientX - touch.current
      touch.current = null
      if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
    }}>
      <div className="flex items-center gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2">
        <button className="btn btn-icon btn-sm bg-white/15" onClick={onClose} aria-label="Close">
          <Icon name="close" className="h-4 w-4" />
        </button>
        <span className="flex-1 text-center text-sm opacity-70">
          {index + 1} of {photos.length}
        </span>
        <button
          className="btn btn-icon btn-sm bg-white/15"
          aria-label={p.key ? 'Download the original' : 'Save'}
          onClick={async () => {
            try {
              const a = document.createElement('a')
              a.href = p.key ? await originalDownload(trip.id, p) : p.src ?? p.thumb
              a.download = p.name || `tabi-${p.undated ? 'undated' : p.day}-${p.id}.jpg`
              a.click()
            } catch {
              toast('Could not download that photo', 'error')
            }
          }}
        >
          <Icon name="download" className="h-4 w-4" />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center" onClick={onClose}>
        {p.video ? (
          <video
            key={p.id}
            className="max-h-full max-w-full"
            controls
            playsInline
            preload="metadata"
            poster={full?.id === p.id ? full.url : p.thumb || undefined}
            src={movie?.id === p.id ? movie.url : undefined}
            onClick={(e) => e.stopPropagation()}
          >
            This browser cannot play this video. Use the download button to save it.
          </video>
        ) : (
          <img key={p.id} src={full?.id === p.id ? full.url : p.thumb || undefined} alt={p.caption} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
        )}
        {index > 0 && (
          <button className="absolute left-2 hidden h-11 w-11 items-center justify-center rounded-full bg-white/15 lg:flex" onClick={(e) => (e.stopPropagation(), go(-1))} aria-label="Previous">
            <Icon name="back" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button className="absolute right-2 hidden h-11 w-11 items-center justify-center rounded-full bg-white/15 lg:flex" onClick={(e) => (e.stopPropagation(), go(1))} aria-label="Next">
            <Icon name="arrow" />
          </button>
        )}
      </div>

      <div className="max-h-[42dvh] overflow-y-auto px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-xl">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-medium">
              {photoIcon(p.category)} {p.category}
            </span>
            <span className="flex-1" />
            <button className={`btn btn-sm bg-white/15 ${p.fav ? 'text-rose-400' : 'text-white'}`} aria-label={p.fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => editPhoto(trip.id, p.id, { fav: !p.fav })}>
              {p.fav ? '♥' : '♡'}
            </button>
            <button
              className="btn btn-sm bg-white/15 text-white"
              disabled={making}
              onClick={async () => {
                setMaking(true)
                try {
                  await shareImage(await postcard(p, trip.name, p.undated ? '' : new Date(p.takenAt).toLocaleDateString('en-AU', { timeZone: trip.timezone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), await viewBlob(trip.id, p)), `postcard-${p.undated ? 'undated' : p.day}.jpg`, trip.name)
                } catch {
                  toast('Could not make the postcard', 'error')
                }
                setMaking(false)
              }}
            >
              ✉️ {making ? 'Making…' : 'Postcard'}
            </button>
            <button className="btn btn-sm bg-white/15 text-white" onClick={() => setEditing(!editing)}>
              <Icon name="edit" className="h-4 w-4" /> {editing ? 'Done' : 'Edit'}
            </button>
            <button
              className="btn btn-icon btn-sm bg-white/15 text-white"
              aria-label="Delete photo"
              onClick={() => {
                if (!confirm('Delete this photo for everyone?')) return
                removePhoto(trip.id, p.id)
                if (p.key) deleteFiles(trip.id, p.id)
                if (photos.length === 1) onClose()
                else onIndex(Math.max(0, index - (index === photos.length - 1 ? 1 : 0)))
              }}
            >
              <Icon name="trash" className="h-4 w-4" />
            </button>
          </div>

          {editing ? (
            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {[...new Set([...PHOTO_CATEGORIES.map((c) => c.value), p.category])].map((c) => (
                  <button key={c} className="chip" data-on={p.category === c} onClick={() => editPhoto(trip.id, p.id, { category: c, categoryByHand: true })}>
                    {photoIcon(c)} {c}
                  </button>
                ))}
              </div>
              <button className="chip self-start" onClick={() => setUndated(trip.id, [p.id], !p.undated)}>
                📅 {p.undated ? 'Restore the camera date' : 'The date is wrong, show as undated'}
              </button>
              <input maxLength={LIMITS.caption} className="input" key={p.id} defaultValue={p.caption} placeholder="Caption" onBlur={(e) => e.target.value !== p.caption && editPhoto(trip.id, p.id, { caption: e.target.value.trim() })} />
            </div>
          ) : (
            p.caption && <p className="mt-3 text-lg">{p.caption}</p>
          )}

          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="opacity-60">Taken</dt>
            <dd>{when}</dd>
            {(p.place || p.city) && (
              <>
                <dt className="opacity-60">Where</dt>
                <dd>{[p.place, p.city].filter(Boolean).join(', ')}</dd>
              </>
            )}
            {p.lat !== undefined && p.lon !== undefined && (
              <>
                <dt className="opacity-60">Location</dt>
                <dd>
                  <a className="underline" href={`https://www.google.com/maps?q=${p.lat},${p.lon}`} target="_blank" rel="noreferrer">
                    {p.lat.toFixed(4)}, {p.lon.toFixed(4)}
                  </a>{' '}
                  <span className="opacity-60">({p.locSource === 'photo' ? 'from the photo' : p.locSource === 'idea' ? 'from the place' : 'where you were'})</span>
                </dd>
              </>
            )}
            {p.camera && (
              <>
                <dt className="opacity-60">Camera</dt>
                <dd>{p.camera}</dd>
              </>
            )}
            <dt className="opacity-60">Size</dt>
            <dd>
              {p.w > 0 && `${p.w} × ${p.h} · `}
              {p.bytes >= 1e6 ? `${(p.bytes / 1e6).toFixed(1)} MB` : `${Math.round(p.bytes / 1000)} KB`}
              {p.key && p.name && <span className="opacity-60"> · original {p.name.split('.').pop()?.toUpperCase()}</span>}
            </dd>
            <dt className="opacity-60">Added by</dt>
            <dd>{who}</dd>
          </dl>
        </div>
      </div>
    </div>,
    document.body,
  )
}
