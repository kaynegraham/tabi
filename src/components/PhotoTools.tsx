import { useMemo, useRef, useState } from 'react'
import Sheet from './Sheet'
import { useTrip } from '../trip'
import { kindOf, photoIcon } from '../lib/photoCategories'
import { setCategories } from '../lib/db'
import { canSaveToFolder, downloadOneByOne, saveToFolder, type Progress } from '../lib/photoDownload'
import { toast } from '../lib/toast'
import type { Photo } from '../types'

const size = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`)

// Which make a device or a file name belongs to, so a file with no camera inside it can still be put with its camera (an iPhone's
// IMG_0001.MOV with the iPhone the photos came from, a Sony DSC0001 with the Sony).
const familyOf = (s: string) => (/apple|iphone|ipad/i.test(s) ? 'apple' : /sony/i.test(s) ? 'sony' : /samsung|galaxy|pixel|google|xiaomi|oneplus|huawei|oppo|sm-[a-z]\d/i.test(s) ? 'android' : '')
const guessFamily = (name: string) =>
  /^(DSC[F_]?\d{4,}|C\d{4}\.)/i.test(name)
    ? 'sony'
    : /^(PXL_|VID_|IMG_)\d{8}[_-]\d{6}/i.test(name)
      ? 'android'
      : /^(IMG_|IMG-|RPReplay|Screenshot|Screen Recording|[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12})/i.test(name) || /\.(heic|mov)$/i.test(name)
      ? 'apple'
      : /^(PXL_|VID_|IMG_)?\d{8}[_-]\d{6}/i.test(name)
        ? 'android'
        : ''
const GUESS: Record<string, string> = { sony: 'Sony-style files (DSC…, C…)', apple: 'iPhone-style files (IMG_…)', android: 'Android-style files (dated names)' }

// The commonest camera recorded in the files, for each make
const knownDevices = (photos: Photo[]) => {
  const count = new Map<string, Map<string, number>>()
  for (const p of photos) {
    const f = p.camera && familyOf(p.camera)
    if (f) count.set(f, count.get(f)?.set(p.camera!, (count.get(f)?.get(p.camera!) ?? 0) + 1) ?? new Map([[p.camera!, 1]]))
  }
  return Object.fromEntries([...count].map(([f, m]) => [f, [...m].sort((a, b) => b[1] - a[1])[0][0]]))
}
const deviceOf = (p: Photo, known: Record<string, string>) => {
  if (p.camera) return p.camera
  const f = guessFamily(p.name ?? '')
  return f ? (known[f] ?? GUESS[f]) : ''
}
const isPhone = (device: string) => /iphone|ipad|android|galaxy|pixel|samsung|sm-[a-z]\d|xiaomi|oneplus|huawei|oppo/i.test(device)
const SAVED = 'tabi-device-owners'
const savedOwners = (tripId: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(`${SAVED}-${tripId}`) ?? '{}')
  } catch {
    return {}
  }
}

export default function PhotoTools({ tripId, photos, current, onClose }: { tripId: string; photos: Photo[]; current: string; onClose: () => void }) {
  const [which, setWhich] = useState(current)
  const [busy, setBusy] = useState(false)
  const [prog, setProg] = useState<Progress | null>(null)
  const stopped = useRef(false)
  const { members } = useTrip()
  const [owners, setOwners] = useState<Record<string, string>>(() => savedOwners(tripId))

  const cats = useMemo(() => {
    const m = new Map<string, number>()
    photos.forEach((p) => m.set(p.category, (m.get(p.category) ?? 0) + 1))
    return [...m]
  }, [photos])
  const chosen = which ? photos.filter((p) => p.category === which) : photos
  const files = chosen.filter((p) => p.key)
  const bytes = files.reduce((n, p) => n + (p.bytes || 0), 0)
  // photos with no real category yet (a plain "Other", or imports that were not sorted)
  const unsorted = photos.filter((p) => p.name && (p.category === 'Other' || p.category === 'FTP import'))

  const sort = () => {
    setCategories(tripId, unsorted.map((p) => [p.id, kindOf(p.name!)]))
    toast(`Sorted ${unsorted.length.toLocaleString()} into Photos, Videos and RAW`)
  }

  const known = useMemo(() => knownDevices(photos), [photos])
  const devices = useMemo(() => {
    const m = new Map<string, number>()
    photos.forEach((p) => {
      const d = deviceOf(p, known)
      if (d) m.set(d, (m.get(d) ?? 0) + 1)
    })
    return [...m].sort((a, b) => b[1] - a[1])
  }, [photos, known])
  // "Alex's phone", "Sam's camera", or the device's own name when no one is chosen
  const labelFor = (device: string) => (owners[device] ? `${owners[device]}'s ${isPhone(device) ? 'phone' : 'camera'}` : device.slice(0, 40))
  const unknown = photos.filter((p) => !deviceOf(p, known))
  const byDevice = photos.filter((p) => deviceOf(p, known) && p.category !== labelFor(deviceOf(p, known)))
  const sortDevice = () => {
    try {
      localStorage.setItem(`${SAVED}-${tripId}`, JSON.stringify(owners))
    } catch {
      // not saved, the choices only last until the sheet closes
    }
    setCategories(tripId, byDevice.map((p) => [p.id, labelFor(deviceOf(p, known))]))
    toast(`Sorted ${byDevice.length.toLocaleString()} by device`)
  }

  const go = async (folder: boolean) => {
    stopped.current = false
    setBusy(true)
    setProg({ done: 0, failed: 0, bytes: 0, total: files.length, skipped: 0 })
    try {
      const r = await (folder ? saveToFolder : downloadOneByOne)(tripId, files, setProg, () => stopped.current)
      toast(stopped.current ? 'Stopped' : `Saved ${r.done.toLocaleString()}${r.skipped ? `, ${r.skipped.toLocaleString()} already there` : ''}${r.failed ? `, ${r.failed} failed` : ''}`, r.failed ? 'error' : undefined)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Could not save the files', 'error')
    }
    setBusy(false)
  }

  return (
    <Sheet title="Sort and download" onClose={busy ? () => {} : onClose}>
      <div className="flex flex-col gap-5">
        {unsorted.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">Sort imports</h3>
            <p className="text-sm text-muted">{unsorted.length.toLocaleString()} files are in Other. Split them into Photos, Videos and RAW by file type.</p>
            <button className="btn" onClick={sort}>
              Sort {unsorted.length.toLocaleString()} files
            </button>
          </div>
        )}

        {devices.length === 0 && <p className="text-sm text-muted">No camera or phone could be told apart from these files, so there is nothing to sort by device.</p>}
        {devices.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="font-semibold">Sort by device</h3>
            <p className="text-sm text-muted">Say whose each camera or phone is, and every photo from it goes into a category like "Alex's phone". Files with no camera in them are sorted by how they are named, so videos from the same camera go with it.</p>
            {devices.map(([d, n]) => (
              <div key={d} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {d} <span className="text-muted">({n.toLocaleString()})</span>
                </span>
                <select className="input !min-h-10 !w-36 shrink-0" value={owners[d] ?? ''} onChange={(e) => setOwners({ ...owners, [d]: e.target.value })} aria-label={`Whose is the ${d}`}>
                  <option value="">Just the name</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {unknown.length > 0 && (
              <p className="text-xs text-muted">
                {unknown.length.toLocaleString()} files have no camera info and a name that does not say which device made them, so they stay put. For example: {unknown.slice(0, 4).map((p) => p.name || 'unnamed').join(', ')}.
              </p>
            )}
            <button className="btn" disabled={!byDevice.length} onClick={sortDevice}>
              {byDevice.length ? `Sort ${byDevice.length.toLocaleString()} photos` : 'Already sorted'}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Download originals</h3>
          <select className="input" value={which} onChange={(e) => setWhich(e.target.value)} disabled={busy}>
            <option value="">Everything ({photos.length.toLocaleString()})</option>
            {cats.map(([c, n]) => (
              <option key={c} value={c}>
                {photoIcon(c)} {c} ({n.toLocaleString()})
              </option>
            ))}
          </select>
          <p className="text-sm text-muted">
            {files.length.toLocaleString()} files, {size(bytes)}.
            {canSaveToFolder ? ' Saved into a folder you pick, with a subfolder for each category. Files already there are skipped, so you can stop and carry on later.' : ' This browser saves them as ordinary downloads, one after another. For a whole trip, use Chrome or Edge on a computer to save straight into a folder.'}
          </p>
          {prog && (
            <>
              <div className="h-2 overflow-hidden rounded-full bg-surface3" aria-hidden>
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${prog.total ? ((prog.done + prog.failed + prog.skipped) / prog.total) * 100 : 0}%` }} />
              </div>
              <p className="text-sm text-muted">
                {(prog.done + prog.skipped).toLocaleString()} of {prog.total.toLocaleString()} · {size(prog.bytes)} saved{prog.failed ? ` · ${prog.failed} failed` : ''}
              </p>
            </>
          )}
          {busy ? (
            <button className="btn" onClick={() => (stopped.current = true)}>
              Stop
            </button>
          ) : (
            <button className="btn btn-primary min-h-12" disabled={!files.length} onClick={() => go(canSaveToFolder)}>
              {canSaveToFolder ? 'Save to a folder' : 'Download one by one'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
