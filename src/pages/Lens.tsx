import { useRef, useState } from 'react'
import { useAuth, displayName } from '../auth'
import { useTrip } from '../trip'
import { ai, AiError, aiPlace, parseJson } from '../lib/ai'
import { shrink, processPhoto } from '../lib/photo'
import { dayOf } from '../lib/dates'
import { newPhotoRef, savePhoto } from '../lib/db'
import { toast } from '../lib/toast'
import Icon from '../components/Icon'

interface Result {
  summary?: string
  items?: { jp: string; romaji?: string; en: string; price?: string; note?: string }[]
  allergens?: string[]
  tips?: string[]
}

export default function Lens() {
  const { user } = useAuth()
  const { trip, cityOn, pack } = useTrip()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [raw, setRaw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const pick = async (f?: File) => {
    if (!f) return
    setFile(f)
    setResult(null)
    setRaw('')
    setError('')
    setBusy(true)
    try {
      const image = await shrink(f, 1400, 0.8)
      setPreview(image)
      const text = await ai({ kind: 'translate', image, place: aiPlace(trip, pack) })
      const parsed = parseJson<Result>(text)
      if (parsed) setResult(parsed)
      else setRaw(text)
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Could not read that photo.')
    }
    setBusy(false)
  }

  const keep = async () => {
    if (!file) return
    try {
      const m = await processPhoto(file)
      const day = dayOf(m.takenAt, trip.timezone)
      savePhoto(trip.id, newPhotoRef(trip.id).id, {
        src: m.src,
        thumb: m.thumb,
        w: m.w,
        h: m.h,
        bytes: m.bytes,
        category: 'Signs & menus',
        caption: result?.summary ?? '',
        takenAt: m.takenAt,
        day,
        city: cityOn(day),
        ...(m.lat !== undefined ? { lat: m.lat, lon: m.lon, locSource: 'photo' as const } : {}),
        uploaderId: user!.uid,
        uploaderName: displayName(user!),
        createdAt: Date.now(),
      })
      toast('Saved to the photo bank')
    } catch {
      toast('Could not save that photo', 'error')
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <button className="btn btn-primary min-h-14 text-base" disabled={busy} onClick={() => input.current?.click()}>
        <Icon name="camera" /> {busy ? 'Reading…' : file ? 'Scan another' : 'Scan a menu or sign'}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (pick(e.target.files?.[0]), (e.target.value = ''))} />

      {!file && (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <span className="text-5xl">🔍</span>
          <h2 className="display text-2xl font-semibold">Snap and translate</h2>
          <p className="max-w-sm text-muted">Point the camera at a menu, ticket machine, sign or label. Tabi reads the text, translates it, and flags things like pork, shellfish, egg or alcohol.</p>
        </div>
      )}

      {preview && <img src={preview} alt="" className="max-h-72 w-full rounded-3xl object-cover" />}
      {busy && <p className="text-center text-muted">Reading the text…</p>}
      {error && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm text-accent">{error}</p>}
      {raw && <p className="card whitespace-pre-wrap p-4 text-sm">{raw}</p>}

      {result && (
        <>
          {result.summary && <p className="text-lg font-medium">{result.summary}</p>}
          {result.allergens && result.allergens.length > 0 && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4">
              <div className="mb-2 text-sm font-semibold text-red-400">Watch for</div>
              <div className="flex flex-wrap gap-2">
                {result.allergens.map((a) => (
                  <span key={a} className="rounded-full bg-red-500/20 px-3 py-1 text-sm">
                    {a}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Guesses from the text. Always ask staff if an allergy matters.</p>
            </div>
          )}
          <div className="card divide-y divide-line overflow-hidden">
            {(result.items ?? []).map((it, n) => (
              <div key={n} className="p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{it.en}</span>
                  {it.price && <span className="shrink-0 text-sm text-muted">{it.price}</span>}
                </div>
                <div className="text-sm text-muted">
                  {it.jp}
                  {it.romaji ? ` · ${it.romaji}` : ''}
                </div>
                {it.note && <div className="mt-1 text-sm">{it.note}</div>}
              </div>
            ))}
          </div>
          {result.tips && result.tips.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm text-muted">
              {result.tips.map((t) => (
                <li key={t}>💡 {t}</li>
              ))}
            </ul>
          )}
          <button className="btn" onClick={keep}>
            <Icon name="download" className="h-4 w-4" /> Save photo to the bank
          </button>
        </>
      )}
    </div>
  )
}
