import { useState } from 'react'
import { useTrip } from '../trip'
import { CATEGORIES, PRIORITIES, priority } from '../lib/constants'
import { nextOrder } from '../lib/schedule'
import { scheduleIdea } from '../lib/db'
import IdeaCard from '../components/IdeaCard'
import IdeaForm from '../components/IdeaForm'
import DayPicker from '../components/DayPicker'
import Icon from '../components/Icon'
import Discover from '../components/Discover'
import type { Idea } from '../types'

const statuses = [
  { value: 'unscheduled', label: 'Pool' },
  { value: 'scheduled', label: 'Planned' },
  { value: 'all', label: 'All' },
] as const

// Every word typed must be found somewhere in the idea: its name, city, address, notes or category.
const matches = (i: Idea, query: string) => {
  const hay = `${i.title} ${i.city} ${i.placeName ?? ''} ${i.notes ?? ''} ${i.category} ${i.scheduledDay ?? ''}`.toLowerCase()
  return query.split(/\s+/).every((w) => hay.includes(w))
}

export default function Ideas() {
  const { trip, ideas, cities } = useTrip()
  const [city, setCity] = useState('')
  const [cat, setCat] = useState('')
  const [prio, setPrio] = useState('')
  const [status, setStatus] = useState<(typeof statuses)[number]['value']>('unscheduled')
  const [editing, setEditing] = useState<Idea | null>(null)
  const [scheduling, setScheduling] = useState<Idea | null>(null)
  const [discovering, setDiscovering] = useState(false)
  const [adding, setAdding] = useState(false)
  const [q, setQ] = useState('')

  const query = q.trim().toLowerCase()
  const shown = ideas
    .filter(
      (i) =>
        (!city || i.city === city) &&
        (!cat || i.category === cat) &&
        (!prio || i.priority === prio) &&
        // searching looks through everything saved, planned or not
        (query ? matches(i, query) : status === 'all' || (status === 'scheduled') === Boolean(i.scheduledDay)),
    )
    .sort((a, b) => priority(a.priority).rank - priority(b.priority).rank || b.createdAt - a.createdAt)

  const filtered = Boolean(city || cat || prio || query)

  return (
    <div>
      <div className="sticky top-[calc(4.25rem+env(safe-area-inset-top))] z-20 -mx-4 mb-5 flex flex-col gap-3 bg-bg/80 px-4 py-3 backdrop-blur-xl lg:static lg:top-0 lg:mx-0 lg:flex-row lg:flex-wrap lg:items-center lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="flex gap-2 lg:contents">
        <div className="grid flex-1 grid-cols-3 rounded-2xl border border-line bg-surface p-1 lg:w-72 lg:flex-none">
          {statuses.map((s) => (
            <button
              key={s.value}
              className={`min-h-9 rounded-xl text-sm font-semibold transition ${status === s.value ? 'bg-surface3 text-fg' : 'text-muted'}`}
              onClick={() => setStatus(s.value)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button className="btn shrink-0 lg:order-last" onClick={() => setDiscovering(true)}>
          <Icon name="sparkle" className="h-4 w-4 text-accent" /> Discover
        </button>
        <button className="guest-hide btn btn-primary shrink-0 lg:order-last" onClick={() => setAdding(true)}>
          <Icon name="plus" className="h-4 w-4" /> Add
        </button>
        </div>
        <div className="relative lg:w-64">
          <input className="input min-h-10 pr-10 text-sm" type="search" placeholder="Search your ideas" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your ideas" />
          {q && (
            <button className="absolute top-1/2 right-2 -translate-y-1/2 p-1.5 text-muted" onClick={() => setQ('')} aria-label="Clear search">
              <Icon name="close" className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="scroll-x lg:flex-1">
          <button className="chip" data-on={city === ''} onClick={() => setCity('')}>
            All cities
          </button>
          {cities.map((c) => (
            <button key={c} className="chip" data-on={city === c} onClick={() => setCity(city === c ? '' : c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex">
          <select className="input min-h-10 py-0 text-sm lg:w-44" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
          <select className="input min-h-10 py-0 text-sm lg:w-40" value={prio} onChange={(e) => setPrio(e.target.value)} aria-label="Priority">
            <option value="">Any priority</option>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 border-dashed p-10 text-center">
          <span className="text-4xl">{filtered ? '🔍' : '💡'}</span>
          <h3 className="display text-xl font-semibold">{filtered ? 'Nothing matches' : status === 'scheduled' ? 'Nothing planned yet' : 'The pool is empty'}</h3>
          <p className="text-muted">{filtered ? 'Try different words, or clear a filter.' : 'Tap Add to drop in a place, a meal, anything you might do.'}</p>
        </div>
      ) : (
        <div className="grid border-t border-line lg:grid-cols-2 lg:gap-x-10">
          {shown.map((i) => (
            <IdeaCard
              key={i.id}
              idea={i}
              onEdit={() => setEditing(i)}
              actions={
                <button className="guest-hide btn btn-sm" onClick={() => setScheduling(i)}>
                  <Icon name="calendar" className="h-4 w-4" />
                  {i.scheduledDay ? 'Move' : 'Add to day'}
                </button>
              }
            />
          ))}
        </div>
      )}

      {editing && <IdeaForm idea={editing} onClose={() => setEditing(null)} />}
      {adding && <IdeaForm defaultCity={city || cities[0] || ''} onClose={() => setAdding(false)} />}
      {discovering && <Discover onClose={() => setDiscovering(false)} />}
      {scheduling && (
        <DayPicker
          title="Add to day"
          city={scheduling.city}
          current={scheduling.scheduledDay}
          onPick={(d) => scheduleIdea(trip.id, scheduling.id, d, nextOrder(ideas, d))}
          onClose={() => setScheduling(null)}
        />
      )}
    </div>
  )
}
