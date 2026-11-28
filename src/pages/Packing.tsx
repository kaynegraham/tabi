import { useState } from 'react'
import { LIMITS } from '../lib/validate'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addPackItems, editPackItem, removePackItem, tickPackItem } from '../lib/db'
import { STARTER } from '../lib/packing'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import type { PackItem } from '../types'

export default function Packing() {
  const { trip, packing, pack, country } = useTrip()
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [group, setGroup] = useState('Other')
  const [editing, setEditing] = useState<PackItem | null>(null)
  const uid = user!.uid

  const groups = [...new Set(packing.map((p) => p.group))]
  const done = packing.filter((p) => p.doneBy.includes(uid)).length

  // Starter items are only ever suggestions: anything already on the list is left out.
  const have = new Set(packing.map((p) => p.text.trim().toLowerCase()))
  const starter = pack?.packing ?? STARTER
  const suggestions = starter.map((g) => ({ group: g.group, items: g.items.filter((t) => !have.has(t.toLowerCase())) })).filter((g) => g.items.length > 0)

  const add = () => {
    if (!text.trim()) return
    addPackItems(trip.id, [{ text: text.trim(), group }])
    setText('')
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5 lg:mx-0">
      {packing.length > 0 && (
        <div className="card p-4">
          <div className="mb-2 flex justify-between text-sm">
            <span className="font-semibold">Your list</span>
            <span className="text-muted">
              {done} of {packing.length} packed
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface3">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(done / packing.length) * 100}%` }} />
          </div>
        </div>
      )}

      {groups.map((g) => (
        <section key={g}>
          <h2 className="display mb-2 px-1 text-lg font-semibold">{g}</h2>
          <div className="card divide-y divide-line overflow-hidden">
            {packing
              .filter((p) => p.group === g)
              .sort((a, b) => a.createdAt - b.createdAt)
              .map((p) => {
                const mine = p.doneBy.includes(uid)
                return (
                  <div key={p.id} className="flex items-center gap-3 px-4">
                    <button className="flex min-h-12 flex-1 items-center gap-3 text-left" onClick={() => tickPackItem(trip.id, p.id, uid, !mine)}>
                      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${mine ? 'border-transparent bg-accent text-accent-fg' : 'border-line'}`}>{mine && <Icon name="check" className="h-4 w-4" />}</span>
                      <span className={mine ? 'text-muted line-through' : ''}>{p.text}</span>
                    </button>
                    {p.doneBy.filter((u) => u !== uid).length > 0 && <span className="text-xs text-muted">{p.doneBy.length > 1 && mine ? 'both' : 'other'} ✓</span>}
                    <button className="p-2 text-muted" onClick={() => setEditing(p)} aria-label={`Edit ${p.text}`}>
                      <Icon name="edit" className="h-4 w-4" />
                    </button>
                    <button className="p-2 text-muted" onClick={() => removePackItem(trip.id, p.id)} aria-label="Remove">
                      <Icon name="close" className="h-4 w-4" />
                    </button>
                  </div>
                )
              })}
          </div>
        </section>
      ))}

      {packing.length === 0 && <p className="px-1 text-muted">Your list is empty. Add what you need to pack, or pick from the suggestions below. You each tick your own, and anything you add is shared.</p>}

      <div className="flex gap-2">
        <input maxLength={LIMITS.packing} className="input" placeholder="Add an item" aria-label="Add an item" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <select className="input w-auto" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Group">
          {[...new Set([...groups, ...starter.map((g) => g.group), 'Other'])].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <button className="btn btn-primary btn-icon h-12 w-12 shrink-0" onClick={add} aria-label="Add">
          <Icon name="plus" />
        </button>
      </div>

      {suggestions.length > 0 && (
        <section className="card flex flex-col gap-4 p-4">
          <div>
            <h2 className="display text-lg font-semibold">Suggestions{country ? ` for ${country.name}` : ''}</h2>
            <p className="text-sm text-muted">Tap an item to add it to your list.</p>
          </div>
          {suggestions.map((g) => (
            <div key={g.group}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-muted">{g.group}</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => addPackItems(trip.id, g.items.map((t) => ({ text: t, group: g.group })))}>
                  Add all
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {g.items.map((t) => (
                  <button key={t} className="flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface2 px-3 py-1.5 text-left text-sm transition active:scale-95 lg:hover:border-surface3" onClick={() => addPackItems(trip.id, [{ text: t, group: g.group }])}>
                    <Icon name="plus" className="h-3.5 w-3.5 shrink-0 text-muted" /> {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      {editing && <PackEdit item={editing} groups={groups} onClose={() => setEditing(null)} />}
    </div>
  )
}

function PackEdit({ item, groups, onClose }: { item: PackItem; groups: string[]; onClose: () => void }) {
  const { trip } = useTrip()
  const [text, setText] = useState(item.text)
  const [group, setGroup] = useState(item.group)

  return (
    <Sheet title="Edit item" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input maxLength={LIMITS.packing} className="input min-h-13 text-lg font-medium" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
        <input maxLength={LIMITS.category} className="input" placeholder="Group" value={group} onChange={(e) => setGroup(e.target.value)} />
        <div className="scroll-x">
          {groups.map((g) => (
            <button key={g} type="button" className="chip" data-on={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <button
          className="btn btn-primary min-h-12"
          disabled={!text.trim()}
          onClick={() => {
            editPackItem(trip.id, item.id, { text: text.trim(), group: group.trim() || 'Other' })
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}
