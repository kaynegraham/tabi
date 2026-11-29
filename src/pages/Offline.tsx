import { useEffect, useRef, useState } from 'react'
import { useTrip } from '../trip'
import { geocodeCity, type Coords } from '../lib/geo'
import { findStay } from '../lib/places'
import { AVG_TILE_BYTES, downloadPack, readPack, removePack, tileList, type Detail, type Progress } from '../lib/mapPack'
import { toast } from '../lib/toast'
import { useOnline } from '../lib/useOnline'
import Icon from '../components/Icon'

const mb = (b: number) => `${Math.max(1, Math.round(b / 1_000_000))} MB`

export default function Offline() {
  const { ideas, stopsFull, cities, pack: destinationPack } = useTrip()
  const online = useOnline()
  const [points, setPoints] = useState<Coords[]>([])
  // still looking up hotels and cities; the pinned ideas are counted straight away
  const [looking, setLooking] = useState(true)
  const [detail, setDetail] = useState<Detail>('standard')
  const [pack, setPack] = useState(readPack)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [storage, setStorage] = useState<{ used: number; quota: number } | null>(null)
  const abort = useRef<AbortController | null>(null)

  const key = `${ideas.map((i) => `${i.lat},${i.lon}`).join('|')}#${stopsFull.map((s) => s.accommodation).join('|')}#${cities.join('|')}`
  useEffect(() => {
    let alive = true
    ;(async () => {
      const pts: Coords[] = ideas.filter((i) => i.lat !== undefined && i.lon !== undefined).map((i) => ({ lat: i.lat!, lon: i.lon! }))
      setPoints([...pts])
      setLooking(true)
      // a lookup that hangs (no signal, a slow server) must not leave the page stuck
      const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 8000))]).catch(() => null)
      const found = await Promise.all([
        ...cities.map((c) => within(geocodeCity(c))),
        ...stopsFull.filter((s) => s.accommodation).map((s) => within(findStay(s.accommodation!, s.address, s.city))),
      ])
      for (const at of found) if (at) pts.push(at)
      if (alive) {
        setPoints(pts)
        setLooking(false)
      }
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setStorage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {})
  }, [pack, progress])

  const tiles = points.length ? tileList(points, detail).length : 0
  const estimate = tiles * AVG_TILE_BYTES
  const busy = progress !== null

  const start = async () => {
    const ctl = new AbortController()
    abort.current = ctl
    setProgress({ done: 0, total: tiles, bytes: 0 })
    try {
      const p = await downloadPack(points, detail, setProgress, ctl.signal)
      if (ctl.signal.aborted) toast('Download stopped')
      else {
        setPack(p)
        toast('Map saved for offline use')
      }
    } catch {
      toast('Download failed. Check your connection and try again.', 'error')
    }
    setProgress(null)
  }

  const remove = async () => {
    await removePack()
    setPack(null)
    toast('Offline map removed')
  }

  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  const checks = [
    { ok: standalone, label: 'Installed to your home screen', hint: 'Open Tabi in your browser, then Share, then Add to Home Screen.' },
    { ok: true, label: 'Trip data saved on this device', hint: 'Ideas, days and stops load without signal once opened here.' },
    ...(destinationPack?.phrases ? [{ ok: true, label: `${destinationPack.phrases.language} phrases${destinationPack.placeCard ? ' and address cards' : ''}`, hint: 'Built in. No signal needed to show or read them.' }] : []),
    { ok: Boolean(pack), label: 'Map downloaded', hint: 'Download it below, on Wi-Fi.' },
  ]

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:mx-0">
      <section className="card p-5">
        <h2 className="display mb-3 text-xl font-semibold">Ready for no signal?</h2>
        <ul className="flex flex-col gap-3">
          {checks.map((c) => (
            <li key={c.label} className="flex items-start gap-3">
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${c.ok ? 'bg-accent/15 text-accent' : 'bg-surface3 text-muted'}`}>
                {c.ok ? <Icon name="check" className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-current" />}
              </span>
              <span className="min-w-0">
                <span className="block font-medium">{c.label}</span>
                {!c.ok && <span className="block text-sm text-muted">{c.hint}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="display text-xl font-semibold">Offline map</h2>
        <p className="mt-1 text-sm text-muted">
          Saves map tiles around your {cities.length > 1 ? `${cities.length} cities, ` : ''}hotels and every idea with a pin, so the Map tab works on the plane and underground.
        </p>

        {pack && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface2 p-3.5">
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{mb(pack.bytes)} saved</div>
              <div className="text-xs text-muted">
                {pack.tiles} tiles · {new Date(pack.at).toLocaleDateString()}
              </div>
            </div>
            <button className="btn btn-sm" onClick={remove} disabled={busy}>
              Remove
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {(['standard', 'detailed'] as const).map((d) => {
            const n = points.length ? tileList(points, d).length : 0
            return (
              <button
                key={d}
                disabled={busy}
                onClick={() => setDetail(d)}
                className={`rounded-2xl border p-3.5 text-left transition ${detail === d ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}
              >
                <span className="block font-semibold capitalize">{d}</span>
                <span className="block text-xs text-muted">{points.length ? `about ${mb(n * AVG_TILE_BYTES)}` : looking ? 'working it out…' : 'nothing to save yet'}</span>
                <span className="block text-xs text-muted">{d === 'standard' ? 'Streets and stations' : 'Closer street detail'}</span>
              </button>
            )
          })}
        </div>

        {progress ? (
          <div className="mt-4">
            <div className="h-2 overflow-hidden rounded-full bg-surface3">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between text-sm text-muted">
              <span>
                {progress.done} of {progress.total} tiles · {mb(progress.bytes)}
              </span>
              <button className="btn btn-sm" onClick={() => abort.current?.abort()}>
                Stop
              </button>
            </div>
          </div>
        ) : (
          <button className="btn btn-primary mt-4 min-h-12 w-full" disabled={!online || points.length === 0} onClick={start}>
            <Icon name="download" /> {pack ? 'Update' : 'Download'} map{points.length ? ` (${mb(estimate)})` : ''}
          </button>
        )}
        {!online && <p className="mt-2 text-sm text-muted">Connect to the internet to download.</p>}
        {online && !looking && points.length === 0 && <p className="mt-2 text-sm text-muted">Nothing to save yet. Add a stay on the Route page, or an idea with a place, and the map around it can be downloaded.</p>}
        {storage && storage.quota > 0 && (
          <p className="mt-3 text-xs text-muted">
            Using {mb(storage.used)} of about {mb(storage.quota)} available on this device.
          </p>
        )}
      </section>
    </div>
  )
}
