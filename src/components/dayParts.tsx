import { useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useTrip } from '../trip'
import { diffDays, fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { placeIdeas, reorderIdeas, scheduleIdea, unscheduleIdea } from '../lib/db'
import { category } from '../lib/constants'
import { dayRouteUrl } from '../lib/route'
import ScheduledItem from './ScheduledItem'
import IdeaPicker from './IdeaPicker'
import Icon from './Icon'
import WeatherChip from './WeatherChip'
import FlightRow, { flightsOn } from './FlightRow'
import DayNote from './DayNote'
import HoursNote from './HoursNote'
import IdeaForm from './IdeaForm'
import NearbySmall from './NearbySmall'
import { culprit, daySummary, leg } from '../lib/legs'
import { toast } from '../lib/toast'
import TrainSheet, { TrainRow, trainsOn } from './TrainSheet'
import IdeaThumb from './IdeaThumb'
import StayLink from './StayLink'
import OptimizeSheet from './OptimizeSheet'
import { TransferRow } from './Transfers'
import { isOutdoors } from '../lib/outdoors'
import type { Idea, Train } from '../types'

// A stable colour per city, used on the calendar and in the legend.
const cityHue = (city: string) => [...city.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17)
export const cityColor = (city: string, alpha = 1) => (city ? `hsl(${cityHue(city)} 65% 58% / ${alpha})` : `rgba(140,150,160,${alpha})`)

const outdoors = isOutdoors
// a long map name like "Cat Cafe Mocha Lounge Ikebukuro East Store, 4F 1 Chome…" is just its first part
const short = (t: string) => t.split(',')[0].slice(0, 40).trim()

export function RainNote({ items, day }: { items: Idea[]; day?: string }) {
  const { trip, ideas } = useTrip()
  // anything already done does not need a rain warning
  const o = items.find((i) => !i.done && outdoors(i))
  if (!o) return null
  // an indoor idea from the same city that has no day yet, to put in its place
  const indoor = day ? ideas.filter((i) => !i.scheduledDay && !outdoors(i) && i.city === o.city).sort((a, b) => (b.priority === 'must' ? 1 : 0) - (a.priority === 'must' ? 1 : 0))[0] : undefined
  return (
    <div className="mb-2 rounded-xl bg-keen/10 px-3 py-2 text-xs text-keen">
      <p>Rain likely. {short(o.title)} is outdoors, so maybe swap days.</p>
      {indoor && day && (
        <button
          className="mt-1.5 font-semibold underline"
          onClick={() => {
            unscheduleIdea(trip.id, o.id)
            scheduleIdea(trip.id, indoor.id, day, o.order)
            toast(`Swapped ${short(o.title)} for ${short(indoor.title)}. ${short(o.title)} is back in your ideas.`)
          }}
        >
          Swap for {short(indoor.title)} (indoors)
        </button>
      )}
    </div>
  )
}

export function RouteLink({ items, day, compact }: { items: Idea[]; day: string; compact?: boolean }) {
  const { stopOn } = useTrip()
  const url = dayRouteUrl(items, stopOn(day))
  if (!url) return null
  return (
    <a className={`btn btn-sm ${compact ? 'btn-icon' : ''}`} href={url} target="_blank" rel="noreferrer" aria-label="Route for the day">
      <Icon name="route" className="h-4 w-4" /> {!compact && 'Route'}
    </a>
  )
}

export function CityPill({ city }: { city: string }) {
  return (
    <span className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap" style={{ background: cityColor(city, 0.16), color: city ? cityColor(city) : 'var(--muted)' }}>
      {city || 'No stop'}
    </span>
  )
}

export function SortableRow({ idea, handle }: { idea: Idea; handle?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: idea.id })
  const drag = { ...attributes, ...listeners }
  return (
    <div
      ref={setNodeRef}
      {...(handle ? {} : drag)}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, opacity: isDragging ? 0.4 : 1 }}
    >
      <ScheduledItem idea={idea} handle={handle ? drag : undefined} />
    </div>
  )
}

// dnd-kit's own edge scrolling is far too fast for a board of two weeks of days: one touch of the edge flies to the start or end
export const AUTOSCROLL = { acceleration: 4, interval: 10, threshold: { x: 0.1, y: 0.12 } }

export const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (hits.length) {
    const items = hits.filter((h) => !String(h.id).startsWith('day:') && h.id !== 'pool')
    return items.length ? items : hits
  }
  return closestCenter(args)
}

// Applies a drop: onto a day (placing it at the spot dropped on, or the end), or onto the pool (unschedule).
export function dropIdea(tripId: string, ideas: Idea[], e: DragEndEvent) {
  const idea = ideas.find((i) => i.id === e.active.id)
  if (!idea || !e.over) return
  const overId = String(e.over.id)
  const overIdea = ideas.find((i) => i.id === overId)
  const target = overIdea ? (overIdea.scheduledDay ? `day:${overIdea.scheduledDay}` : 'pool') : overId

  if (target === 'pool') {
    if (idea.scheduledDay) unscheduleIdea(tripId, idea.id)
    return
  }
  if (!target.startsWith('day:')) return
  const day = target.slice(4)
  const original = itemsOn(ideas, day)
  const list = original.filter((i) => i.id !== idea.id)
  let index = overIdea && overIdea.scheduledDay === day ? list.findIndex((i) => i.id === overIdea.id) : list.length
  if (overIdea && idea.scheduledDay === day && original.findIndex((i) => i.id === idea.id) < original.findIndex((i) => i.id === overIdea.id)) index += 1
  list.splice(index, 0, idea)
  placeIdeas(tripId, day, list.map((i) => i.id))
}

// One full day: header, flights, reorderable items, add and route buttons.
export function DayCard({ day, refEl, className = '' }: { day: string; refEl?: React.Ref<HTMLElement>; className?: string }) {
  const { trip, today, ideas, cityOn, staysOn, weatherOn, flights, transfers, trains } = useTrip()
  const [picking, setPicking] = useState(false)
  const [train, setTrain] = useState<Train | 'new' | null>(null)
  const [optimizing, setOptimizing] = useState(false)
  const [fixing, setFixing] = useState<Idea | null>(null)
  const items = itemsOn(ideas, day)
  const stays = staysOn(day)
  const isToday = day === today
  const w = weatherOn(day)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const from = items.findIndex((i) => i.id === e.active.id)
    const to = items.findIndex((i) => i.id === e.over!.id)
    reorderIdeas(trip.id, arrayMove(items, from, to).map((i) => i.id))
  }

  return (
    <section ref={refEl} className={`card scroll-mt-20 p-4 ${isToday ? 'border-accent/70 ring-4 ring-accent/10' : ''} ${className}`}>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl leading-none ${isToday ? 'text-white' : 'bg-surface2'}`}
          style={isToday ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' } : undefined}
        >
          <span className="text-[9px] font-bold tracking-widest opacity-70">DAY</span>
          <span className="display text-xl font-semibold">{diffDays(trip.startDate, day) + 1}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            {fmtDay(day)}
            {isToday && <span className="ml-2 text-xs font-bold text-accent">TODAY</span>}
          </h2>
          {w && (
            <p className="flex items-center gap-2 text-xs text-muted">
              <WeatherChip w={w} />
            </p>
          )}
          {stays.map((st) => (
            <p key={st.id} className="flex text-xs text-muted">
              <StayLink name={st.accommodation!} />
            </p>
          ))}
        </div>
        <CityPill city={cityOn(day)} />
      </div>
      {w?.wet && !w.typical && <RainNote items={items} day={day} />}
      <DayNote day={day} />
      {daySummary(items) && <p className="mb-2 px-1 text-xs text-muted">{daySummary(items)}</p>}

      {transfers.filter((t) => t.date === day).map((t) => (
        <TransferRow key={t.id} t={t} />
      ))}
      {flightsOn(flights, day).length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {flightsOn(flights, day).map(({ flight, leg }) => (
            <FlightRow key={flight.id + leg} flight={flight} leg={leg} />
          ))}
        </div>
      )}
      {trainsOn(trains, day).length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {trainsOn(trains, day).map((t) => (
            <TrainRow key={t.id} train={t} onOpen={() => setTrain(t)} />
          ))}
        </div>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} autoScroll={AUTOSCROLL}>
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-2">
            {items.map((i, n) => (
              <div key={i.id} className="flex flex-col gap-1">
                {n > 0 && leg(items[n - 1], i) && (
                  leg(items[n - 1], i)!.suspect ? (
                    <button className="mx-3 rounded-lg bg-keen/10 px-3 py-1.5 text-left text-[11px] font-medium text-keen" onClick={() => setFixing(culprit(items, n))}>
                      ⚠ {leg(items[n - 1], i)!.text}. Tap to check the pin for {culprit(items, n).title}
                    </button>
                  ) : (
                    <div className="px-4 text-[11px] text-muted">↓ {leg(items[n - 1], i)!.text}</div>
                  )
                )}
                <SortableRow idea={i} handle />
                <HoursNote idea={i} />
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <NearbySmall day={day} />

      <div className="mt-3 flex flex-wrap gap-2">
        <button className={`btn btn-sm flex-1 whitespace-nowrap ${items.length === 0 ? 'min-h-12 border-dashed bg-transparent text-muted' : ''}`} onClick={() => setPicking(true)}>
          <Icon name="plus" className="h-4 w-4" /> {items.length === 0 ? 'Nothing planned. Add an idea' : 'Add idea'}
        </button>
        {items.length >= 3 && (
          <button className="btn btn-sm" onClick={() => setOptimizing(true)}>
            <Icon name="swap" className="h-4 w-4" /> Best order
          </button>
        )}
        <button className="btn btn-sm" onClick={() => setTrain('new')}>
          🎫 Booking
        </button>
        <button className="btn btn-sm" aria-label="Copy the day as text" onClick={() => copyDay(day, items, trip.dayNotes?.[day], toast)}>
          <Icon name="copy" className="h-4 w-4" />
        </button>
        <RouteLink items={items} day={day} />
      </div>
      {train && <TrainSheet existing={train === 'new' ? null : train} day={day} onClose={() => setTrain(null)} />}
      {fixing && <IdeaForm idea={fixing} onClose={() => setFixing(null)} />}
      {picking && <IdeaPicker day={day} onClose={() => setPicking(false)} />}
      {optimizing && <OptimizeSheet day={day} items={items} onClose={() => setOptimizing(false)} />}
    </section>
  )
}

export function PoolPanel({
  pool,
  cities,
  city,
  setCity,
  onEdit,
  bare,
}: {
  pool: Idea[]
  cities: string[]
  city: string
  setCity: (c: string) => void
  onEdit: (i: Idea) => void
  // inside another card: no card chrome of its own
  bare?: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: 'pool' })
  return (
    <aside
      ref={setNodeRef}
      className={`flex flex-col gap-3 transition ${bare ? '' : `card sticky top-6 max-h-[calc(100dvh-3rem)] p-4 ${isOver ? 'border-accent bg-surface2' : ''}`}`}
    >
      {!bare && (
        <div className="flex items-baseline justify-between">
          <h2 className="display text-xl font-semibold">Idea pool</h2>
          <span className="text-sm text-muted">{pool.length}</span>
        </div>
      )}
      <div className="scroll-x shrink-0">
        <button className="chip" data-on={city === ''} onClick={() => setCity('')}>
          All
        </button>
        {cities.map((c) => (
          <button key={c} className="chip" data-on={city === c} onClick={() => setCity(city === c ? '' : c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="-mr-2 flex flex-1 flex-col gap-2 overflow-y-auto pr-2">
        {pool.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Pool is empty. Drop a card here to send it back.</p>}
        {pool.map((i) => (
          <PoolCard key={i.id} idea={i} onEdit={() => onEdit(i)} />
        ))}
      </div>
    </aside>
  )
}

function PoolCard({ idea, onEdit }: { idea: Idea; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: idea.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onEdit}
      className={`flex cursor-grab items-center gap-3 rounded-2xl border border-line bg-surface2 p-2.5 transition active:cursor-grabbing lg:hover:border-surface3 ${isDragging ? 'opacity-40' : ''}`}
    >
      <IdeaThumb idea={idea} size={38} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{idea.title}</span>
        <span className="block truncate text-xs text-muted">
          {idea.city} · {category(idea.category).label}
        </span>
      </span>
      <span className={`h-2 w-2 shrink-0 rounded-full ${idea.priority === 'must' ? 'bg-accent' : idea.priority === 'keen' ? 'bg-keen' : 'bg-maybe'}`} />
    </div>
  )
}

function copyDay(day: string, items: Idea[], note: string | undefined, say: (m: string) => void) {
  const lines = [`${fmtDay(day)}`, ...(note ? [note] : []), ...items.map((i) => `${i.scheduledTime ? `${i.scheduledTime} ` : '• '}${i.title}${i.city ? ` (${i.city})` : ''}`)]
  navigator.clipboard?.writeText(lines.join('\n')).then(() => say('Day copied. Paste it into a chat.'), () => say('Could not copy'))
}
