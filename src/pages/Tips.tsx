import { useMemo, useState } from 'react'
import { clean, LIMITS, normalizeUrl } from '../lib/validate'
import { useAuth, displayName } from '../auth'
import { useTrip } from '../trip'
import { findDupe } from '../lib/dupes'
import { addTips, newTipRef, removeTip, saveTip } from '../lib/db'
import { GENERAL_TIPS, TIP_CATEGORIES, tipIcon } from '../lib/tips'
import type { TipPack } from '../destinations/types'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import type { Tip } from '../types'

const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '')
  } catch {
    return u
  }
}

export default function Tips() {
  const { trip, tips, pack, country } = useTrip()
  const { user } = useAuth()
  const packs: TipPack[] = pack?.tipPacks ?? [{ id: 'general', emoji: '🧭', title: country ? `Starter tips for ${country.name}` : 'Starter tips', blurb: 'Money, staying connected, health and safety.', tips: GENERAL_TIPS }]
  const [first, ...more] = packs
  const [cat, setCat] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Tip | 'new' | null>(null)

  const cats = useMemo(() => {
    const counts = new Map<string, number>()
    tips.forEach((t) => counts.set(t.category, (counts.get(t.category) ?? 0) + 1))
    return [...counts]
  }, [tips])
  const shown = tips.filter((t) => (!cat || t.category === cat) && (!q.trim() || `${t.title} ${t.body}`.toLowerCase().includes(q.trim().toLowerCase())))
  const groups = [...new Set(shown.map((t) => t.category))]

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <div className="flex gap-2">
        <input className="input" placeholder="Search tips" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-primary shrink-0" onClick={() => setEditing('new')}>
          <Icon name="plus" className="h-4 w-4" /> Add
        </button>
      </div>

      {cats.length > 1 && (
        <div className="scroll-x">
          <button className="chip" data-on={!cat} onClick={() => setCat('')}>
            All {tips.length}
          </button>
          {cats.map(([c, n]) => (
            <button key={c} className="chip" data-on={cat === c} onClick={() => setCat(cat === c ? '' : c)}>
              {tipIcon(c)} {c} {n}
            </button>
          ))}
        </div>
      )}

      {tips.length === 0 && (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <span className="text-5xl">💡</span>
          <h2 className="display text-2xl font-semibold">Tips and advice</h2>
          <p className="max-w-sm text-muted">Keep the helpful stuff in one place: train advice, which review site to trust, eSIM links, the anti-hangover list. Sort it by category and you both see it.</p>
          <button className="btn btn-primary" onClick={() => addTips(trip.id, user!, first.tips)}>
            {first.emoji} {first.title} ({first.tips.length} tips)
          </button>
          <p className="text-xs text-muted">You can edit or delete any of them.</p>
        </div>
      )}

      {tips.length > 0 &&
        more
          .filter((p) => !p.unless || tips.filter((t) => t.category === p.unless!.category).length < p.unless.atLeast)
          .map((p) => (
            <button key={p.id} className="card flex items-center gap-3 p-4 text-left" onClick={() => addTips(trip.id, user!, p.tips)}>
              <span className="text-3xl">{p.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Add the {p.title.toLowerCase()} pack</span>
                <span className="block text-sm text-muted">{p.blurb}</span>
              </span>
              <Icon name="plus" className="h-5 w-5 text-accent" />
            </button>
          ))}

      {groups.map((g) => (
        <section key={g}>
          <h2 className="display mb-2 px-1 text-lg font-semibold">
            {tipIcon(g)} {g}
          </h2>
          <div className="flex flex-col gap-2">
            {shown
              .filter((t) => t.category === g)
              .map((t) => (
                <div key={t.id} className="card p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold">{t.title}</h3>
                      {t.body && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{t.body}</p>}
                      {t.link && (
                        <a className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-accent" href={t.link} target="_blank" rel="noreferrer">
                          <Icon name="arrow" className="h-4 w-4" /> {host(t.link)}
                        </a>
                      )}
                    </div>
                    <button className="btn btn-icon btn-ghost btn-sm shrink-0" onClick={() => setEditing(t)} aria-label={`Edit ${t.title}`}>
                      <Icon name="edit" className="h-4 w-4" />
                    </button>
                  </div>
                  {t.addedByName && <div className="mt-2 text-xs text-muted">Added by {t.addedByName}</div>}
                </div>
              ))}
          </div>
        </section>
      ))}

      {tips.length > 0 && shown.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">No tips match.</p>}

      {editing && <TipSheet existing={editing === 'new' ? null : editing} categories={[...new Set([...TIP_CATEGORIES.map((c) => c.value), ...tips.map((t) => t.category)])]} onClose={() => setEditing(null)} />}
    </div>
  )
}

function TipSheet({ existing, categories, onClose }: { existing: Tip | null; categories: string[]; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, tips } = useTrip()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [body, setBody] = useState(existing?.body ?? '')
  const [category, setCategory] = useState(existing?.category ?? 'Other')
  const [custom, setCustom] = useState('')
  const [link, setLink] = useState(existing?.link ?? '')

  const dupe = findDupe(tips, title, existing?.id)

  const goodLink = normalizeUrl(link)

  const save = () => {
    if (goodLink === null || !title.trim()) return
    const id = existing?.id ?? newTipRef(trip.id).id
    saveTip(trip.id, id, {
      title: clean(title, LIMITS.title),
      body: body.trim().slice(0, LIMITS.tipBody),
      category: clean(custom, LIMITS.category) || category,
      ...(goodLink ? { link: goodLink } : {}),
      addedBy: existing?.addedBy ?? user!.uid,
      addedByName: existing?.addedByName ?? displayName(user!),
      createdAt: existing?.createdAt ?? Date.now(),
    })
    onClose()
  }

  return (
    <Sheet title={existing ? 'Edit tip' : 'Add a tip'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input maxLength={LIMITS.title} className="input min-h-13 text-lg font-medium" autoFocus placeholder="The tip, in a line" value={title} onChange={(e) => setTitle(e.target.value)} />
        {dupe && <p className="rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-sm">Already in your tips: “{dupe.title}”</p>}
        <textarea maxLength={LIMITS.tipBody} className="input min-h-28 py-3" placeholder="More detail (optional)" value={body} onChange={(e) => setBody(e.target.value)} />
        <div>
          <span className="label">Category</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button key={c} type="button" className="chip" data-on={!custom.trim() && category === c} onClick={() => (setCustom(''), setCategory(c))}>
                {tipIcon(c)} {c}
              </button>
            ))}
          </div>
          <input maxLength={LIMITS.category} className="input mt-2" placeholder="Or make a new category" value={custom} onChange={(e) => setCustom(e.target.value)} />
        </div>
        <input maxLength={LIMITS.url} className="input" inputMode="url" placeholder="Link (optional), like tabelog.com" value={link} onChange={(e) => setLink(e.target.value)} />
        <div className="grid grid-cols-[auto_1fr] gap-2">
          {existing && (
            <button
              className="btn btn-icon"
              aria-label="Delete tip"
              onClick={() => {
                if (!confirm(`Delete "${existing.title}"?`)) return
                removeTip(trip.id, existing.id)
                onClose()
              }}
            >
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )}
          {goodLink === null && <p className="col-span-2 text-sm text-accent">The link does not look like a web address.</p>}
          <button className="btn btn-primary min-h-12 col-start-2" disabled={!title.trim() || goodLink === null} onClick={save}>
            {dupe ? 'Add anyway' : 'Save'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
