import { useMemo, useState } from 'react'
import { LIMITS } from '../lib/validate'
import type { Phrase, PhraseGroup } from '../destinations/types'
import { useTrip } from '../trip'
import { newPhraseRef, removePhrase, savePhrase } from '../lib/db'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import type { CustomPhrase } from '../types'

interface Row extends Phrase {
  group: string
  // the saved doc that edits or adds this one; builtin ones have none until changed
  doc?: CustomPhrase
}

const builtinId = (en: string) => `b${[...en].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}`

const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

function speak(text: string, lang: string) {
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  u.rate = 0.9
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
  if (voice) u.voice = voice
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

const OWN: PhraseGroup = { key: 'mine', label: 'Your phrases', icon: '✍️', phrases: [] }

// "110 police, 119 fire and ambulance" becomes two buttons
const emergencyNumbers = (text?: string) =>
  (text ?? '').split(',').map((part) => {
    const number = part.match(/[\d ]{2,}/)?.[0].trim() ?? ''
    return { number, label: part.replace(number, '').replace(/^\s*(or\s+)?/, '').trim() || 'Emergency' }
  }).filter((e) => e.number)

function usePhraseBook() {
  const { pack, country } = useTrip()
  const book = pack?.phrases
  return {
    groups: book?.groups.length ? [...book.groups, OWN] : [OWN],
    speech: book?.speech ?? country?.speech ?? 'en',
    language: book?.language ?? country?.language ?? 'the local language',
    emergency: emergencyNumbers(country?.emergency),
  }
}

export default function Phrases() {
  const book = usePhraseBook()
  const PHRASES = book.groups
  const EMERGENCY = book.emergency
  const [group, setGroup] = useState(PHRASES[0].key)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState<Phrase | null>(null)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const { phrases } = useTrip()

  const all = useMemo(() => {
    const edits = new Map(phrases.filter((p) => p.builtin).map((p) => [p.builtin!, p]))
    const own = phrases.filter((p) => !p.builtin)
    return [
      ...PHRASES.flatMap((g) =>
        g.phrases.flatMap((p): Row[] => {
          const e = edits.get(p.en)
          if (e?.hidden) return []
          return [e ? { en: e.en, ja: e.ja, romaji: e.romaji, group: e.group, doc: e } : { ...p, group: g.key }]
        }),
      ),
      ...own.map((p): Row => ({ en: p.en, ja: p.ja, romaji: p.romaji, group: p.group, doc: p })),
    ]
  }, [phrases, PHRASES])

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) return all.filter((p) => `${p.en} ${p.romaji} ${p.ja}`.toLowerCase().includes(q))
    return all.filter((p) => p.group === group)
  }, [all, group, query])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <input className="input" placeholder="Search phrases" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn btn-primary btn-icon h-12 w-12 shrink-0" aria-label="Add a phrase" onClick={() => setEditing('new')}>
          <Icon name="plus" />
        </button>
      </div>
      {!query && (
        <div className="scroll-x">
          {PHRASES.map((g) => (
            <button key={g.key} className="chip" data-on={group === g.key} onClick={() => setGroup(g.key)}>
              <span>{g.icon}</span> {g.label}
            </button>
          ))}
        </div>
      )}

      {group === 'help' && !query && EMERGENCY.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {EMERGENCY.map((e) => (
            <a key={e.number} href={`tel:${e.number}`} className="card flex flex-col items-center gap-1 border-accent/40 p-4">
              <span className="display text-4xl font-semibold text-accent">{e.number}</span>
              <span className="text-sm text-muted">{e.label}</span>
            </a>
          ))}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {list.length === 0 && <p className="card border-dashed p-6 text-center text-sm text-muted">No phrases match.</p>}
        {list.map((p) => (
          <div key={p.doc?.id ?? p.en + p.ja} className="card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm text-muted">{p.en}</div>
              <button className="btn btn-icon btn-ghost btn-sm -mt-1 -mr-2 shrink-0" aria-label={`Edit ${p.en}`} onClick={() => setEditing(p)}>
                <Icon name="edit" className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-1 text-2xl leading-snug font-semibold">{p.ja}</div>
            <div className="text-sm text-muted italic">{p.romaji}</div>
            <div className="mt-3 flex gap-2">
              <button className="btn btn-sm flex-1" onClick={() => setShown(p)}>
                <Icon name="expand" className="h-4 w-4" /> Show
              </button>
              {canSpeak && (
                <button className="btn btn-sm flex-1" onClick={() => speak(p.ja, book.speech)}>
                  <Icon name="speaker" className="h-4 w-4" /> Say it
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Works offline. Tap Show to turn the screen into a big card to hold up to someone.</p>

      {editing && <PhraseSheet row={editing === 'new' ? null : editing} group={group} onClose={() => setEditing(null)} />}

      {shown && (
        <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-6 bg-white p-8 text-center text-black" onClick={() => setShown(null)}>
          <p className="text-6xl leading-snug font-bold">{shown.ja}</p>
          <p className="text-2xl text-neutral-600">{shown.romaji}</p>
          <p className="text-xl text-neutral-500">{shown.en}</p>
          <p className="mt-6 text-sm text-neutral-400">Tap anywhere to close</p>
        </div>
      )}
    </div>
  )
}

function PhraseSheet({ row, group, onClose }: { row: Row | null; group: string; onClose: () => void }) {
  const { trip } = useTrip()
  const book = usePhraseBook()
  const PHRASES = book.groups
  const [en, setEn] = useState(row?.en ?? '')
  const [ja, setJa] = useState(row?.ja ?? '')
  const [romaji, setRomaji] = useState(row?.romaji ?? '')
  const [g, setG] = useState(row?.group ?? group)
  const original = row && !row.doc ? row : null

  const save = () => {
    const id = row?.doc?.id ?? (original ? builtinId(original.en) : newPhraseRef(trip.id).id)
    const builtin = row?.doc?.builtin ?? original?.en
    savePhrase(trip.id, id, { group: g, en: en.trim(), ja: ja.trim(), romaji: romaji.trim(), ...(builtin ? { builtin } : {}) })
    onClose()
  }

  const remove = () => {
    if (!row || !window.confirm(`Delete "${row.en}"?`)) return
    const builtin = row.doc?.builtin ?? original?.en
    if (builtin) savePhrase(trip.id, row.doc?.id ?? builtinId(builtin), { group: row.group, en: row.en, ja: row.ja, romaji: row.romaji, builtin, hidden: true })
    else removePhrase(trip.id, row.doc!.id)
    onClose()
  }

  return (
    <Sheet title={row ? 'Edit phrase' : 'Add a phrase'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input maxLength={LIMITS.phrase} className="input min-h-13 text-lg font-medium" autoFocus={!row} placeholder="In English" value={en} onChange={(e) => setEn(e.target.value)} />
        <input maxLength={LIMITS.phrase} className="input text-lg" lang={book.speech} placeholder={`In ${book.language}`} value={ja} onChange={(e) => setJa(e.target.value)} />
        <input maxLength={LIMITS.phrase} className="input" placeholder="How to say it" value={romaji} onChange={(e) => setRomaji(e.target.value)} />
        <div className="scroll-x">
          {PHRASES.map((x) => (
            <button key={x.key} type="button" className="chip" data-on={g === x.key} onClick={() => setG(x.key)}>
              {x.icon} {x.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          {row && (
            <button className="btn btn-icon" aria-label="Delete phrase" onClick={remove}>
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )}
          <button className="btn btn-primary min-h-12 col-start-2" disabled={!en.trim() || !ja.trim()} onClick={save}>
            Save
          </button>
        </div>
      </div>
    </Sheet>
  )
}
