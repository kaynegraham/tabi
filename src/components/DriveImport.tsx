import { useEffect, useRef, useState } from 'react'
import Sheet from './Sheet'
import { IMPORT_SCOPE, list, toSource, walk, type DriveEntry, type Place } from '../lib/driveImport'
import { googleToken, hasToken } from '../lib/google'
import type { Source } from '../lib/uploads'

const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} MB`)

// Browse Google Drive and pick photos or whole folders. What is picked goes to the same "add photos" step as photos from the device.
export default function DriveImport({ onClose, onPick }: { onClose: () => void; onPick: (sources: Source[]) => void }) {
  const [connected, setConnected] = useState(hasToken(IMPORT_SCOPE))
  const [trail, setTrail] = useState<{ place: Place; name: string }[]>([{ place: { kind: 'folder', id: 'root' }, name: 'My Drive' }])
  const [items, setItems] = useState<DriveEntry[]>([])
  const [next, setNext] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState<Map<string, DriveEntry>>(new Map())
  const [search, setSearch] = useState('')
  const [counting, setCounting] = useState<number | null>(null)
  const ctl = useRef<AbortController>(null)
  const here = trail[trail.length - 1]

  const load = async (more?: string) => {
    ctl.current?.abort()
    const c = (ctl.current = new AbortController())
    setLoading(true)
    setError('')
    try {
      const page = await list(here.place, more, c.signal)
      if (c.signal.aborted) return
      setItems((prev) => (more ? [...prev, ...page.items] : page.items))
      setNext(page.next)
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Could not read Google Drive')
    }
    if (!c.signal.aborted) setLoading(false)
  }

  useEffect(() => {
    if (connected) void load()
    return () => ctl.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, here])

  const connect = async () => {
    setError('')
    try {
      await googleToken(IMPORT_SCOPE)
      setConnected(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect to Google')
    }
  }

  const photos = items.filter((i) => !i.folder)
  const toggle = (e: DriveEntry) =>
    setChosen((m) => {
      const n = new Map(m)
      n.has(e.id) ? n.delete(e.id) : n.set(e.id, e)
      return n
    })
  const allHere = photos.length > 0 && photos.every((p) => chosen.has(p.id))
  const selectHere = () =>
    setChosen((m) => {
      const n = new Map(m)
      for (const p of photos) allHere ? n.delete(p.id) : n.set(p.id, p)
      return n
    })

  // Everything in this folder and every folder beneath it.
  const wholeFolder = async () => {
    if (here.place.kind !== 'folder') return
    const c = new AbortController()
    ctl.current = c
    setCounting(0)
    setError('')
    try {
      const all = await walk(here.place.id, setCounting, c.signal)
      if (c.signal.aborted) return
      if (!all.length) setError('No photos found in that folder')
      else onPick(all.map(toSource))
    } catch (e) {
      if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Could not read the folder')
    }
    setCounting(null)
  }

  const total = [...chosen.values()].reduce((n, e) => n + e.size, 0)

  return (
    <Sheet title="Import from Google Drive" onClose={onClose}>
      {!connected ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted">Tabi reads your Drive only while you import, and only the photos you choose. It cannot change or delete anything there.</p>
          <button className="btn btn-primary min-h-12" onClick={connect}>
            Connect Google Drive
          </button>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <button className="chip" data-on={here.place.kind === 'folder' && trail.length === 1} onClick={() => setTrail([{ place: { kind: 'folder', id: 'root' }, name: 'My Drive' }])}>
              My Drive
            </button>
            <button className="chip" data-on={here.place.kind === 'shared'} onClick={() => setTrail([{ place: { kind: 'shared' }, name: 'Shared with me' }])}>
              Shared with me
            </button>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (search.trim()) setTrail([{ place: { kind: 'search', text: search.trim() }, name: `Search: ${search.trim()}` }])
            }}
          >
            <input className="input" placeholder="Search photos by name" value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>

          {trail.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 text-sm text-muted">
              {trail.map((t, i) => (
                <button key={i} className={i === trail.length - 1 ? 'font-semibold text-fg' : 'underline'} onClick={() => setTrail(trail.slice(0, i + 1))}>
                  {t.name}
                  {i < trail.length - 1 && ' /'}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {photos.length > 0 && (
              <button className="btn btn-sm" onClick={selectHere}>
                {allHere ? 'Clear these' : `Select all ${photos.length} here`}
              </button>
            )}
            {here.place.kind === 'folder' && (
              <button className="btn btn-sm" disabled={counting !== null} onClick={wholeFolder}>
                {counting === null ? 'Import this folder and its subfolders' : `Finding photos… ${counting.toLocaleString()}`}
              </button>
            )}
          </div>

          <ul className="flex max-h-[44dvh] flex-col overflow-y-auto rounded-2xl border border-line">
            {items.map((e) => (
              <li key={e.id} className="border-b border-line last:border-0">
                {e.folder ? (
                  <button className="flex min-h-12 w-full items-center gap-3 px-3 text-left" onClick={() => setTrail([...trail, { place: { kind: 'folder', id: e.id }, name: e.name }])}>
                    <span aria-hidden>📁</span>
                    <span className="min-w-0 flex-1 truncate">{e.name}</span>
                  </button>
                ) : (
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3">
                    <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={chosen.has(e.id)} onChange={() => toggle(e)} />
                    <span className="min-w-0 flex-1 truncate">{e.name}</span>
                    <span className="shrink-0 text-xs text-muted">{mb(e.size)}</span>
                  </label>
                )}
              </li>
            ))}
            {!loading && !items.length && !error && <li className="p-4 text-center text-muted">No photos or folders here</li>}
            {loading && <li className="p-4 text-center text-muted">Loading…</li>}
          </ul>
          {next && !loading && (
            <button className="btn btn-sm" onClick={() => load(next)}>
              Show more
            </button>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}

          <button className="btn btn-primary min-h-12" disabled={!chosen.size} onClick={() => onPick([...chosen.values()].map(toSource))}>
            {chosen.size ? `Add ${chosen.size} selected (${mb(total)})` : 'Choose photos to add'}
          </button>
        </div>
      )}
    </Sheet>
  )
}
