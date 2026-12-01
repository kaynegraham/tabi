import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LIMITS } from '../lib/validate'
import { usePhotoSorter } from '../lib/usePhotoSorter'
import { matchesSubject, SUBJECTS } from '../lib/photoSubjects'
import { lookDistance } from '../lib/photoSort'
import { useAuth, displayName } from '../auth'
import { useTrip } from '../trip'
import { dayOf, fmtLong } from '../lib/dates'
import { unmarked } from '../lib/photoDates'
import { newPhotoRef, removePhotos, savePhoto, setCategories, setFavs, setUndated } from '../lib/db'
import { processPhoto } from '../lib/photo'
import { usePhotos } from '../lib/usePhotos'
import { PHOTO_CATEGORIES, photoIcon } from '../lib/photoCategories'
import { toast } from '../lib/toast'
import { backupSoon } from '../lib/gdrive'
import { googleConfigured } from '../lib/google'
import { deleteFiles, storageConfig, trackedUsage } from '../lib/photoStore'
import { afterUploads, enqueue, fromFile, type Batch, type Source } from '../lib/uploads'
import { ACCEPT, isMedia, isPhoto } from '../../api/_lib/formats'
import UploadTray from '../components/UploadTray'
import DriveImport from '../components/DriveImport'
import Sheet from '../components/Sheet'
const PhotoTools = lazy(() => import('../components/PhotoTools'))
const Slideshow = lazy(() => import('../components/Slideshow'))
const BestOf = lazy(() => import('../components/BestOf'))
import PlaceCheck from '../components/PlaceCheck'
import PhotoTile from '../components/PhotoTile'
const PhotoCleanup = lazy(() => import('../components/PhotoCleanup'))
import { topPicks } from '../lib/bestOf'
import { sharePoster } from '../lib/poster'
const PhotoMap = lazy(() => import('../components/PhotoMap'))
import PhotoViewer from '../components/PhotoViewer'
import Icon from '../components/Icon'
import type { Photo } from '../types'

const here = () =>
  new Promise<{ lat: number; lon: number } | null>((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }), () => resolve(null), { timeout: 6000, maximumAge: 60000 })
  })

const FAV = '__fav'
const bytesLabel = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`)

// Files from a drop, including whole folders, which the browser hands over as directory entries.
async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  type Entry = { isFile: boolean; isDirectory: boolean; file?: (ok: (f: File) => void, no: () => void) => void; createReader?: () => { readEntries: (ok: (e: Entry[]) => void, no: () => void) => void } }
  const out: File[] = []
  const walk = async (e: Entry): Promise<void> => {
    if (e.isFile) out.push(await new Promise<File>((ok, no) => e.file!(ok, no)))
    else if (e.isDirectory) {
      const r = e.createReader!()
      for (;;) {
        const batch = await new Promise<Entry[]>((ok, no) => r.readEntries(ok, no))
        if (!batch.length) break
        for (const c of batch) await walk(c)
      }
    }
  }
  const entries = [...dt.items].map((i) => (i as unknown as { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.() ?? null)
  if (entries.some(Boolean)) for (const e of entries) e && (await walk(e).catch(() => {}))
  else out.push(...dt.files)
  return out
}

export default function Photos() {
  const { trip } = useTrip()
  const { photos, ready } = usePhotos(trip.id)
  const { user: me } = useAuth()
  const sorter = usePhotoSorter(trip.id, photos, me!.uid)
  const [filter, setFilter] = useState('')
  // what is in the photo (people, cars, places...), separate from the album filter so the two combine
  const [subject, setSubject] = useState('')
  const [bestFirst, setBestFirst] = useState(false)
  const [by, setBy] = useState<'day' | 'all' | 'map'>('day')
  const [tools, setTools] = useState(false)
  const [more, setMore] = useState(false)
  const [show, setShow] = useState(false)
  const [best, setBest] = useState(false)
  const [tidy, setTidy] = useState(false)
  const [posterDay, setPosterDay] = useState('')
  const [sel, setSel] = useState<Set<string> | null>(null)
  const [moving, setMoving] = useState(false)
  const [cols, setCols] = useState<2 | 3 | 4>(() => {
    try {
      return ([2, 3, 4].includes(Number(localStorage.getItem('tabi-photo-cols'))) ? Number(localStorage.getItem('tabi-photo-cols')) : 3) as 2 | 3 | 4
    } catch {
      return 3
    }
  })
  const [limit, setLimit] = useState(150)
  const sentinel = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<{ sources: Source[]; files: File[] } | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [bucket, setBucket] = useState<boolean | null>(null) // null until we know whether photo storage is set up
  const [drive, setDrive] = useState(false)
  const [stored, setStored] = useState<{ bytes: number; files: number } | null>(null)
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let live = true
    storageConfig().then((c) => live && setBucket(c.enabled))
    return () => {
      live = false
    }
  }, [])

  // Once a batch has uploaded, back the trip up to Drive quietly, if Drive is already connected (as it does for small photos)
  useEffect(() => afterUploads((id) => id === trip.id && backupSoon(trip.id, trip.name)), [trip.id, trip.name])

  // How much this trip has stored, now and after each batch of uploads
  useEffect(() => {
    if (!bucket) return
    let live = true
    const read = () => trackedUsage(trip.id).then((u) => live && setStored(u), () => {})
    void read()
    const off = afterUploads((id) => id === trip.id && void read())
    return () => {
      live = false
      off()
    }
  }, [bucket, trip.id])

  const pick = (list: File[]) => {
    const files = list.filter((f) => (bucket === true ? isMedia(f.name, f.type) : isPhoto(f.name, f.type)))
    const skipped = list.length - files.length
    if (skipped) toast(`${skipped} ${skipped === 1 ? 'file was' : 'files were'} not ${bucket === true ? 'photos or videos' : 'photos'} and left out`)
    if (files.length) setPicked({ files, sources: files.map(fromFile) })
  }

  const cats = useMemo(() => {
    const counts = new Map<string, number>()
    photos.forEach((p) => counts.set(p.category, (counts.get(p.category) ?? 0) + 1))
    return [...counts]
  }, [photos])
  const favs = photos.filter((p) => p.fav).length
  const inAlbum = filter === FAV ? photos.filter((p) => p.fav) : filter ? photos.filter((p) => p.category === filter) : photos
  const filtered = subject ? inAlbum.filter((p) => matchesSubject(p, subject)) : inAlbum
  // best first: highest rated at the top, with near-duplicates of a photo already shown moved to the end
  const shown = useMemo(() => {
    if (!bestFirst) return filtered
    const ranked = [...filtered].sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (b.quality ?? -1) - (a.quality ?? -1))
    const kept: Photo[] = []
    const later: Photo[] = []
    for (const p of ranked) (kept.some((q) => lookDistance(q.look, p.look) <= 6 || Math.abs(q.takenAt - p.takenAt) < 3000) ? later : kept).push(p)
    return [...kept, ...later]
  }, [filtered, bestFirst])
  // Newest day first, with the photos whose camera date was wrong gathered at the end instead of under a date they never had
  const groups: { key: string; day: string; list: Photo[] }[] =
    by === 'day' && !bestFirst
      ? [
          ...[...new Set(shown.filter((p) => !unmarked(p, trip)).map((p) => p.day))].sort().reverse().map((d) => ({ key: d, day: d, list: shown.filter((p) => !unmarked(p, trip) && p.day === d) })),
          ...(shown.some((p) => unmarked(p, trip)) ? [{ key: 'undated', day: '', list: shown.filter((p) => unmarked(p, trip)) }] : []),
        ]
      : [{ key: 'all', day: '', list: shown }]

  const chosen = shown.filter((p) => sel?.has(p.id))
  const toggle = useCallback(
    (id: string) =>
      setSel((cur) => {
        const n = new Set(cur ?? [])
        if (n.has(id)) n.delete(id)
        else n.add(id)
        return n
      }),
    [],
  )
  const shownRef = useRef(shown)
  shownRef.current = shown
  const openPhoto = useCallback((p: Photo) => setOpen(shownRef.current.indexOf(p)), [])

  // Only the first screens of photos are drawn; more are added as you scroll, so a trip with thousands opens at once
  useEffect(() => setLimit(150), [filter, by])
  useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setLimit((n) => n + 180), { rootMargin: '1200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [shown.length, by, limit])
  let budget = limit
  const visibleGroups = groups
    .map((g) => {
      const list = g.list.slice(0, Math.max(0, budget))
      budget -= list.length
      return { ...g, list, full: g.list }
    })
    .filter((g) => g.list.length)
  const toggleMany = (list: Photo[]) =>
    setSel((cur) => {
      const n = new Set(cur ?? [])
      const all = list.every((p) => n.has(p.id))
      list.forEach((p) => (all ? n.delete(p.id) : n.add(p.id)))
      return n
    })
  const remove = () => {
    if (!chosen.length || !confirm(`Delete ${chosen.length.toLocaleString()} ${chosen.length === 1 ? 'photo' : 'photos'}? This cannot be undone.`)) return
    removePhotos(trip.id, chosen.map((p) => p.id))
    chosen.forEach((p) => p.key && deleteFiles(trip.id, p.id))
    toast(`Deleted ${chosen.length.toLocaleString()}`)
    setSel(null)
  }

  return (
    <div
      className={`flex flex-col gap-4 ${over ? 'rounded-3xl outline-2 outline-dashed outline-accent' : ''}`}
      onDragOver={(e) => bucket && e.dataTransfer.types.includes('Files') && (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={async (e) => {
        if (!bucket) return
        e.preventDefault()
        setOver(false)
        pick(await filesFromDrop(e.dataTransfer))
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary min-h-11" onClick={() => input.current?.click()}>
          <Icon name="plus" className="h-5 w-5" /> Add photos
        </button>
        <input ref={input} type="file" accept={bucket ? ACCEPT : 'image/*'} multiple className="hidden" onChange={(e) => (e.target.files?.length && pick([...e.target.files]), (e.target.value = ''))} />
        <input ref={folder} type="file" multiple className="hidden" {...{ webkitdirectory: '', directory: '' }} onChange={(e) => (e.target.files?.length && pick([...e.target.files]), (e.target.value = ''))} />
        {photos.length > 0 && (
          <>
            <button className="btn min-h-11" data-on={sel !== null} onClick={() => setSel(sel ? null : new Set())}>
              {sel ? 'Done' : 'Select'}
            </button>
            <button className="btn min-h-11" onClick={() => setShow(true)} aria-label="Play a slideshow">
              ▶ Play
            </button>
          </>
        )}
        <button className="btn btn-icon min-h-11 min-w-11" onClick={() => setMore(true)} aria-label="More">
          <Icon name="more" className="h-5 w-5" />
        </button>
        <span className="flex-1" />
        <div className="flex rounded-2xl border border-line bg-surface p-1">
          {(['day', 'all', 'map'] as const).map((b) => (
            <button key={b} className={`min-h-10 rounded-xl px-3.5 text-sm font-semibold transition ${by === b ? 'bg-surface3 text-fg' : 'text-muted'}`} onClick={() => setBy(b)}>
              {b === 'day' ? 'By day' : b === 'all' ? 'All' : '🗺️ Map'}
            </button>
          ))}
        </div>
      </div>

      <UploadTray />

      {bucket && stored && stored.files > 0 && (
        <p className="px-1 text-sm text-muted">
          {bytesLabel(stored.bytes)} stored for this trip · {stored.files.toLocaleString()} files (originals and viewing copies)
        </p>
      )}

      <PlaceCheck photos={photos} />

      {photos.length > 0 && sorter.unscanned > 0 && (
        <section className="card flex flex-col gap-3 p-4">
          <div className="flex items-start gap-3">
            <span className="text-2xl" aria-hidden>
              ✨
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {sorter.progress
                  ? `Scanning ${sorter.progress.done.toLocaleString()} of ${sorter.progress.total.toLocaleString()}${sorter.progress.minutesLeft ? `, about ${sorter.progress.minutesLeft} min left` : ''}`
                  : `Find the people, cars and places in ${sorter.unscanned === photos.length ? 'your' : 'the other'} ${sorter.unscanned.toLocaleString()} ${sorter.unscanned === 1 ? 'photo' : 'photos'}`}
              </div>
              <p className="text-sm text-muted">
                {sorter.progress
                  ? 'Keep this page open. If you leave, start again later and it carries on where it stopped.'
                  : 'Tabi looks at each photo on this device, so nothing is uploaded, and also picks out the sharpest, best lit shots. Your albums stay as they are. The first time downloads about 15 MB.'}
              </p>
            </div>
          </div>
          {sorter.progress ? (
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface3" role="progressbar" aria-valuemin={0} aria-valuemax={sorter.progress.total} aria-valuenow={sorter.progress.done}>
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(sorter.progress.done / sorter.progress.total) * 100}%` }} />
              </div>
              <button className="btn btn-sm" onClick={sorter.stop}>
                Pause
              </button>
            </div>
          ) : (
            <button className="btn btn-primary self-start" onClick={sorter.scan}>
              Start
            </button>
          )}
        </section>
      )}

      {photos.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="kicker shrink-0">What's in it</span>
            <span className="flex-1" />
            <button className="btn btn-sm" aria-pressed={bestFirst} data-on={bestFirst} onClick={() => setBestFirst(!bestFirst)}>
              ★ Best first
            </button>
            <button className="btn btn-sm btn-primary" onClick={() => setBest(true)}>
              Make a post
            </button>
          </div>
          <div className="scroll-x" role="group" aria-label="What is in the photos">
            <button className="chip" data-on={!subject} onClick={() => setSubject('')}>
              Everything
            </button>
            {SUBJECTS.map((x) => {
              const n = inAlbum.filter((p) => matchesSubject(p, x.id)).length
              if (!n && subject !== x.id) return null
              return (
                <button key={x.id} className="chip" data-on={subject === x.id} aria-pressed={subject === x.id} onClick={() => setSubject(subject === x.id ? '' : x.id)}>
                  {x.icon} {x.label} {n.toLocaleString()}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {cats.length > 0 && (
        <div className="scroll-x" role="group" aria-label="Albums">
          <span className="kicker shrink-0 self-center pr-1">Albums</span>
          <button className="chip" data-on={!filter} onClick={() => setFilter('')}>
            All {photos.length}
          </button>
          {favs > 0 && (
            <button className="chip" data-on={filter === FAV} onClick={() => setFilter(filter === FAV ? '' : FAV)}>
              ♥ Favourites {favs}
            </button>
          )}
          {cats.map(([c, n]) => (
            <button key={c} className="chip" data-on={filter === c} onClick={() => setFilter(filter === c ? '' : c)}>
              {photoIcon(c)} {c} {n}
            </button>
          ))}
        </div>
      )}

      {ready && photos.length === 0 && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <span className="text-5xl">📸</span>
          <h2 className="display text-2xl font-semibold">Photo bank</h2>
          <p className="max-w-sm text-muted">Dump your favourites here, tagged by category. Tabi keeps the time, place and camera, and you both see everything.</p>
        </div>
      )}

      {by === 'map' && photos.length > 0 && (
        <Suspense fallback={<div className="h-[68dvh] animate-pulse rounded-3xl bg-surface2" />}>
          <PhotoMap photos={shown} onOpen={(p) => setOpen(shown.indexOf(p))} />
        </Suspense>
      )}

      {!ready && (
        <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-5 xl:grid-cols-6" aria-hidden>
          {Array.from({ length: 18 }, (_, i) => (
            <div key={i} className="aspect-square animate-pulse rounded-xl bg-surface2" style={{ animationDelay: `${(i % 6) * 90}ms` }} />
          ))}
        </div>
      )}

      {by !== 'map' && visibleGroups.map(({ key, day: d, list, full }) => (
        <section key={key} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 420px' }}>
          {by === 'day' && (
            <div className="mb-2 flex items-center gap-2 px-1">
              <h3 className="display min-w-0 flex-1 text-lg font-semibold">
                {d ? fmtLong(d) : 'Unmarked'}
                {!d && <span className="ml-2 text-sm font-normal text-muted">{full.length.toLocaleString()} · outside the trip dates, or the camera date was wrong</span>}
              </h3>
              {d && full.some((p) => !p.video) && (
                <button
                  className="btn btn-sm"
                  disabled={posterDay === d}
                  onClick={async () => {
                    setPosterDay(d)
                    try {
                      const picks = topPicks(full, Math.min(9, full.length), 0)
                      if (!picks.length) throw new Error('nothing to show')
                      await sharePoster(trip.id, fmtLong(d), trip.name, picks, `${trip.name}-${d}`)
                    } catch {
                      toast('Could not make the poster', 'error')
                    }
                    setPosterDay('')
                  }}
                >
                  {posterDay === d ? 'Making…' : 'Poster'}
                </button>
              )}
              {sel && (
                <button className="btn btn-sm" onClick={() => toggleMany(full)}>
                  {full.every((p) => sel.has(p.id)) ? 'Clear day' : 'Select day'}
                </button>
              )}
              {/* in the unmarked group only the ones someone marked by hand can be given their camera date back */}
              {(d || full.some((p) => p.undated)) && (
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    const ids = (d ? full : full.filter((p) => p.undated)).map((p) => p.id)
                    const n = ids.length.toLocaleString()
                    if (d ? !confirm(`Show these ${n} photos as unmarked? Use this when the camera's date was wrong. You can undo it from the Unmarked group.`) : !confirm(`Give ${n} photos back the date from the camera? Any that are outside the trip dates stay unmarked.`)) return
                    setUndated(trip.id, ids, Boolean(d))
                    toast(d ? `${n} photos are now unmarked` : `${n} photos restored to their camera date`)
                  }}
                >
                  {d ? 'Wrong date?' : 'Restore dates'}
                </button>
              )}
            </div>
          )}
          <div className={`grid gap-1.5 lg:grid-cols-5 xl:grid-cols-6 ${cols === 2 ? 'grid-cols-2' : cols === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {list.map((p) => (
              <PhotoTile key={p.id} p={p} picking={sel !== null} picked={!!sel?.has(p.id)} onOpen={openPhoto} onToggle={toggle} />
            ))}
          </div>
        </section>
      ))}

      {by !== 'map' && limit < shown.length && <div ref={sentinel} className="h-10" />}

      {picked && <AddSheet picked={picked} bucket={bucket === true} photoIds={photos} onClose={() => setPicked(null)} />}
      {drive && (
        <DriveImport
          onClose={() => setDrive(false)}
          onPick={(sources) => {
            setDrive(false)
            setPicked({ sources, files: [] })
          }}
        />
      )}
      {open !== null && <PhotoViewer photos={shown} index={Math.min(open, shown.length - 1)} onIndex={setOpen} onClose={() => setOpen(null)} />}
      {tools && (
        <Suspense fallback={null}>
          <PhotoTools tripId={trip.id} photos={sel && chosen.length ? chosen : photos} current={sel && chosen.length ? '' : filter === FAV ? '' : filter} onClose={() => setTools(false)} />
        </Suspense>
      )}
      {tidy && (
        <Suspense fallback={null}>
          <PhotoCleanup photos={photos} onClose={() => setTidy(false)} />
        </Suspense>
      )}
      {best && (
        <Suspense fallback={null}>
          <BestOf photos={inAlbum} start={subject} onClose={() => setBest(false)} />
        </Suspense>
      )}
      {show && (
        <Suspense fallback={null}>
          <Slideshow photos={sel && chosen.length ? chosen : [...shown].sort((a, b) => a.takenAt - b.takenAt)} onClose={() => setShow(false)} />
        </Suspense>
      )}

      {sel && (
        <div className="fixed inset-x-3 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-xl items-center gap-2 overflow-x-auto rounded-3xl border border-line bg-surface p-2 shadow-2xl lg:bottom-6">
          <span className="shrink-0 px-2 text-sm font-semibold">{chosen.length ? `${chosen.length.toLocaleString()} selected` : 'Tap photos'}</span>
          <button className="btn btn-sm min-h-11 shrink-0" onClick={() => setSel(new Set(shown.map((p) => p.id)))}>
            All
          </button>
          <button className="btn btn-sm min-h-11 shrink-0" disabled={!chosen.length} onClick={() => setFavs(trip.id, chosen.map((p) => p.id), !chosen.every((p) => p.fav))}>
            {chosen.length && chosen.every((p) => p.fav) ? '♡ Unheart' : '♥ Heart'}
          </button>
          <button className="btn btn-sm min-h-11 shrink-0" disabled={!chosen.length} onClick={() => setMoving(true)}>
            Move
          </button>
          <button className="btn btn-sm min-h-11 shrink-0" disabled={!chosen.length} onClick={() => setTools(true)}>
            <Icon name="download" className="h-4 w-4" />
          </button>
          <button className="btn btn-sm min-h-11 shrink-0 text-red-400" disabled={!chosen.length} onClick={remove} aria-label="Delete">
            <Icon name="trash" className="h-4 w-4" />
          </button>
          <button className="btn btn-sm min-h-11 shrink-0" onClick={() => setSel(null)}>
            Done
          </button>
        </div>
      )}

      {moving && (
        <Sheet title={`Move ${chosen.length.toLocaleString()} to…`} onClose={() => setMoving(false)}>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...PHOTO_CATEGORIES.map((c) => c.value), ...cats.map(([c]) => c)])].map((c) => (
              <button
                key={c}
                className="chip min-h-11"
                onClick={() => {
                  setCategories(trip.id, chosen.map((p) => [p.id, c]))
                  toast(`Moved ${chosen.length.toLocaleString()} to ${c}`)
                  setMoving(false)
                  setSel(null)
                }}
              >
                {photoIcon(c)} {c}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {more && (
        <Sheet title="Photos" onClose={() => setMore(false)}>
          <div className="flex flex-col gap-2">
            {bucket && (
              <button className="btn min-h-14 justify-start" onClick={() => (setMore(false), folder.current?.click())}>
                📁 Add a folder
              </button>
            )}
            {bucket && googleConfigured && (
              <button className="btn min-h-14 justify-start" onClick={() => (setMore(false), setDrive(true))}>
                ☁️ From Google Drive
              </button>
            )}
            {photos.length >= 2 && (
              <button className="btn min-h-14 justify-start" onClick={() => (setMore(false), setTidy(true))}>
                🧹 Tidy up duplicates and bursts
              </button>
            )}
            {photos.length >= 6 && (
              <button className="btn min-h-14 justify-start" onClick={() => (setMore(false), setBest(true))}>
                ★ Best of the trip
              </button>
            )}
            {bucket && photos.length > 0 && (
              <button className="btn min-h-14 justify-start" onClick={() => (setMore(false), setTools(true))}>
                <Icon name="download" className="h-5 w-5" /> Sort and download
              </button>
            )}
            <div className="mt-2 flex items-center gap-3 px-1">
              <span className="flex-1 text-sm font-semibold">Photo size</span>
              <div className="flex rounded-2xl border border-line bg-surface p-1">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    className={`min-h-10 min-w-12 rounded-xl text-sm font-semibold ${cols === n ? 'bg-surface3 text-fg' : 'text-muted'}`}
                    onClick={() => {
                      setCols(n)
                      try {
                        localStorage.setItem('tabi-photo-cols', String(n))
                      } catch {
                        // not remembered
                      }
                    }}
                  >
                    {n === 2 ? 'Big' : n === 3 ? 'Medium' : 'Small'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function AddSheet({ picked, bucket, photoIds, onClose }: { picked: { sources: Source[]; files: File[] }; bucket: boolean; photoIds: Photo[]; onClose: () => void }) {
  const files = bucket ? picked.sources : picked.files
  const { user } = useAuth()
  const { trip, ideas, cityOn } = useTrip()
  const [category, setCategory] = useState('Auto')
  const [custom, setCustom] = useState('')
  const [caption, setCaption] = useState('')
  const [ideaId, setIdeaId] = useState('')
  const [progress, setProgress] = useState<number | null>(null)

  const cat = custom.trim() || category
  const idea = ideas.find((i) => i.id === ideaId)
  const total = picked.sources.reduce((n, f) => n + f.size, 0)

  // Photos in the bucket are queued and carry on in the background, so the sheet closes straight away.
  const queue = () => {
    const have = new Set(photoIds.map((p) => p.id))
    let there: Promise<{ lat: number; lon: number } | null> | undefined
    const batch: Batch = {
      tripId: trip.id,
      timezone: trip.timezone,
      uid: user!.uid,
      uploaderName: displayName(user!),
      category: cat,
      caption: caption.trim(),
      idea: idea ? { id: idea.id, title: idea.title, placeName: idea.placeName, city: idea.city, lat: idea.lat, lon: idea.lon } : undefined,
      cityOn,
      has: (id) => have.has(id),
      locate: () => (there ??= here()),
    }
    enqueue(batch, picked.sources)
    onClose()
  }

  const save = async () => {
    setProgress(0)
    let saved = 0
    for (const f of picked.files.slice(0, 20)) {
      try {
        const m = await processPhoto(f)
        let { lat, lon } = m
        let locSource: Photo['locSource'] = lat !== undefined ? 'photo' : undefined
        if (lat === undefined && idea?.lat !== undefined) {
          lat = idea.lat
          lon = idea.lon
          locSource = 'idea'
        } else if (lat === undefined && Date.now() - m.takenAt < 15 * 60_000) {
          const h = await here()
          if (h) {
            lat = h.lat
            lon = h.lon
            locSource = 'device'
          }
        }
        const day = dayOf(m.takenAt, trip.timezone)
        savePhoto(trip.id, newPhotoRef(trip.id).id, {
          src: m.src,
          thumb: m.thumb,
          w: m.w,
          h: m.h,
          bytes: m.bytes,
          ...(cat === 'Auto' ? { category: 'Photos', autoSort: true } : { category: cat }),
          caption: caption.trim(),
          takenAt: m.takenAt,
          day,
          city: idea?.city ?? cityOn(day),
          ...(lat !== undefined ? { lat, lon, locSource } : {}),
          ...(idea ? { place: idea.placeName || idea.title, ideaId: idea.id } : {}),
          ...(m.camera ? { camera: m.camera } : {}),
          uploaderId: user!.uid,
          uploaderName: displayName(user!),
          createdAt: Date.now(),
        } as Omit<Photo, 'id'>)
        saved++
      } catch {
        toast(`Could not read ${f.name || 'a photo'}`, 'error')
      }
      setProgress((p) => (p ?? 0) + 1)
    }
    if (saved) {
      toast(`${saved} ${saved === 1 ? 'photo' : 'photos'} added`)
      backupSoon(trip.id, trip.name)
    }
    onClose()
  }

  return (
    <Sheet title={`Add ${files.length.toLocaleString()} ${files.length === 1 ? 'photo' : 'photos'}`} onClose={progress === null ? onClose : () => {}}>
      <div className="flex flex-col gap-4">
        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-2">
            <button className="chip" data-on={!custom.trim() && category === 'Auto'} onClick={() => (setCustom(''), setCategory('Auto'))}>
              ✨ Sort for me
            </button>
            {PHOTO_CATEGORIES.map((c) => (
              <button key={c.value} className="chip" data-on={!custom.trim() && category === c.value} onClick={() => (setCustom(''), setCategory(c.value))}>
                {c.icon} {c.value}
              </button>
            ))}
          </div>
          <input maxLength={LIMITS.category} className="input mt-2" placeholder="Or make a new category" value={custom} onChange={(e) => setCustom(e.target.value)} />
          {cat === 'Auto' && <p className="mt-2 text-xs text-muted">Tabi looks at each photo on this device and puts it in Food, Cars, Sights, People and so on. Nothing is uploaded to do it. Change any of them later.</p>}
        </div>
        <input maxLength={LIMITS.caption} className="input" placeholder="Caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
        <div>
          <span className="label">Place (optional)</span>
          <select className="input" value={ideaId} onChange={(e) => setIdeaId(e.target.value)}>
            <option value="">No place, use the photo's location</option>
            {ideas.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title} · {i.city}
              </option>
            ))}
          </select>
        </div>
        {bucket ? (
          <p className="text-sm text-muted">
            {bytesLabel(total)} in all. Originals are kept exactly as shot (JPG, PNG, HEIC and RAW), with a viewing copy made for the app. Time and location are read from each photo. Uploads carry on in the background and resume if the connection drops.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">Time and location are read from the photo where it has them. Photos are stored shrunk, so they work offline.</p>
            {files.length > 20 && <p className="text-sm text-muted">Only the first 20 will be added this time.</p>}
          </>
        )}
        <button className="btn btn-primary min-h-12" disabled={progress !== null} onClick={bucket ? queue : save}>
          {bucket ? 'Add' : progress === null ? 'Add' : `Adding ${Math.min(progress + 1, Math.min(files.length, 20))} of ${Math.min(files.length, 20)}…`}
        </button>
      </div>
    </Sheet>
  )
}
