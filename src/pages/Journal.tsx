import { useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useAuth, displayName } from '../auth'
import { useTrip } from '../trip'
import { fmtLong } from '../lib/dates'
import { entryId, removeEntry, saveEntry } from '../lib/db'
import { shrink } from '../lib/photo'
import { itemsOn } from '../lib/schedule'
import { toast } from '../lib/toast'
import { backupSoon } from '../lib/gdrive'
import { category } from '../lib/constants'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import Avatar from '../components/Avatar'
import WeatherChip from '../components/WeatherChip'
import type { Entry } from '../types'

const MOODS = ['🤩', '😄', '😌', '😴', '🤤', '🥵', '🌧️', '🤯']
const MAX_PHOTOS = 3

export default function Journal() {
  const { trip, days, today, entries, ideas, expenses, cityOn, weatherOn, people: members, money } = useTrip()
  const fmtHome = money.home
  const homeOf = money.homeOf
  const { user } = useAuth()
  const [writing, setWriting] = useState<string | null>(null)
  const [look, setLook] = useState<string | null>(null)

  const past = days.filter((d) => d <= today).reverse()
  const done = ideas.filter((i) => i.done && i.scheduledDay)
  const cities = new Set(past.map(cityOn).filter(Boolean))
  const photos = entries.reduce((n, e) => n + e.photos.length, 0)
  const written = new Set(entries.map((e) => e.day)).size

  const asText = () =>
    [...past]
      .reverse()
      .map((d) => {
        const es = entries.filter((e) => e.day === d)
        const did = itemsOn(ideas, d).filter((i) => i.done).map((i) => i.title)
        if (!es.length && !did.length) return ''
        return [`${fmtLong(d)}${cityOn(d) ? ` · ${cityOn(d)}` : ''}`, did.length ? `Did: ${did.join(', ')}` : '', ...es.map((e) => `${e.mood} ${e.authorName}: ${e.text}`)].filter(Boolean).join('\n')
      })
      .filter(Boolean)
      .join('\n\n')

  const share = async () => {
    const text = `${trip.name}\n\n${asText()}`
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.name, text })
        return
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      toast('Trip log copied')
    } catch {
      toast('Could not copy', 'error')
    }
  }

  if (past.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-2 p-12 text-center">
        <span className="text-5xl">📓</span>
        <h2 className="display text-2xl font-semibold">Your trip log starts on day one</h2>
        <p className="text-muted">Each day you can jot a few lines, pick a mood and add photos. It all works offline.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:mx-0">
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          [past.length, 'days'],
          [cities.size, cities.size === 1 ? 'city' : 'cities'],
          [done.length, 'done'],
          [photos, 'photos'],
        ].map(([n, l]) => (
          <div key={l} className="card p-3">
            <div className="display text-3xl font-semibold">{n}</div>
            <div className="text-xs text-muted">{l}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn btn-sm flex-1" onClick={share} disabled={written === 0}>
          <Icon name="copy" className="h-4 w-4" /> Share trip log
        </button>
      </div>

      {past.map((d) => {
        const es = entries.filter((e) => e.day === d).sort((a, b) => a.createdAt - b.createdAt)
        const did = itemsOn(ideas, d).filter((i) => i.done)
        const spend = expenses.filter((e) => e.date === d).reduce((n, e) => n + homeOf(e), 0)
        const mine = es.find((e) => e.authorId === user!.uid)
        return (
          <section key={d} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="display text-xl font-semibold">{fmtLong(d)}</h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
                  {cityOn(d) && <span>{cityOn(d)}</span>}
                  <WeatherChip w={weatherOn(d)} />
                  {spend > 0 && <span>{fmtHome(spend)}</span>}
                </div>
              </div>
              <button className="btn btn-sm shrink-0" onClick={() => setWriting(d)}>
                <Icon name={mine ? 'edit' : 'plus'} className="h-4 w-4" /> {mine ? 'Edit' : 'Write'}
              </button>
            </div>

            {did.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {did.map((i) => (
                  <span key={i.id} className="rounded-full bg-surface2 px-2.5 py-1 text-xs">
                    {category(i.category).icon} {i.title}
                  </span>
                ))}
              </div>
            )}

            {es.length === 0 && did.length === 0 && <p className="mt-3 text-sm text-muted">Nothing logged yet.</p>}

            <div className="mt-3 flex flex-col gap-3">
              {es.map((e) => (
                <div key={e.id} className="rounded-2xl bg-surface2 p-3.5">
                  <div className="mb-1.5 flex items-center gap-2 text-sm">
                    <Avatar name={e.authorName || nameFor(members, e.authorId)} size={22} />
                    <span className="font-medium">{e.authorName}</span>
                    <span className="text-lg">{e.mood}</span>
                  </div>
                  {e.text && <p className="whitespace-pre-wrap">{e.text}</p>}
                  {e.photos.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                      {e.photos.map((p, n) => (
                        <button key={n} className="aspect-square overflow-hidden rounded-xl" onClick={() => setLook(p)} aria-label={`Open photo ${n + 1}`}>
                          <img src={p} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )
      })}

      {writing && <WriteSheet day={writing} existing={entries.find((e) => e.id === entryId(writing, user!.uid))} onClose={() => setWriting(null)} />}
      {look && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4" onClick={() => setLook(null)}>
          <img src={look} alt="" className="max-h-full max-w-full rounded-2xl" />
        </div>
      )}
    </div>
  )
}

const nameFor = (members: { id: string; name: string }[], uid: string) => members.find((m) => m.id === uid)?.name ?? 'Someone'

function WriteSheet({ day, existing, onClose }: { day: string; existing?: Entry; onClose: () => void }) {
  const { user } = useAuth()
  const { trip } = useTrip()
  const [text, setText] = useState(existing?.text ?? '')
  const [mood, setMood] = useState(existing?.mood ?? '😄')
  const [photos, setPhotos] = useState<string[]>(existing?.photos ?? [])
  const [busy, setBusy] = useState(false)

  const add = async (files: FileList | null) => {
    if (!files) return
    setBusy(true)
    try {
      const room = MAX_PHOTOS - photos.length
      const next = await Promise.all([...files].slice(0, room).map((f) => shrink(f)))
      setPhotos((p) => [...p, ...next])
    } catch {
      toast('Could not read that photo', 'error')
    }
    setBusy(false)
  }

  const save = () => {
    if (!text.trim() && photos.length === 0) {
      if (existing) removeEntry(trip.id, existing.id)
      onClose()
      return
    }
    saveEntry(trip.id, {
      day,
      authorId: user!.uid,
      authorName: displayName(user!),
      text: text.trim(),
      mood,
      photos,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    backupSoon(trip.id, trip.name)
    onClose()
  }

  return (
    <Sheet title={fmtLong(day)} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="scroll-x">
          {MOODS.map((m) => (
            <button key={m} className="chip text-lg" data-on={mood === m} onClick={() => setMood(m)}>
              {m}
            </button>
          ))}
        </div>
        <textarea maxLength={LIMITS.journal} className="input min-h-36 py-3" autoFocus placeholder="What happened today? Best bite, wrong turn, something funny…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p, n) => (
            <div key={n} className="relative aspect-square overflow-hidden rounded-2xl">
              <img src={p} alt="" className="h-full w-full object-cover" />
              <button className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white" onClick={() => setPhotos(photos.filter((_, i) => i !== n))} aria-label="Remove photo">
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line text-sm text-muted">
              <Icon name="plus" className="h-5 w-5" />
              {busy ? 'Adding…' : 'Photo'}
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
            </label>
          )}
        </div>
        <button className="btn btn-primary min-h-12" disabled={busy} onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  )
}
