import { useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useTrip } from '../trip'
import { addDays, diffDays, fmtLong } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { category } from '../lib/constants'
import { weatherIcon } from '../lib/weather'
import { useDesktop } from '../lib/useDesktop'
import TrainSheet, { trainsOn } from './TrainSheet'
import { AUTOSCROLL, DayCard, PoolPanel, cityColor, collision, dropIdea } from './dayParts'
import { flightsOn } from './FlightRow'
import IdeaForm from './IdeaForm'
import IdeaThumb from './IdeaThumb'
import StayLink from './StayLink'
import Icon from './Icon'
import type { Idea, Train } from '../types'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTH = new Intl.DateTimeFormat('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dow = (d: string) => (new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay() + 6) % 7
const monthOf = (d: string) => MONTH.format(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, 1)))

const dot = { must: 'bg-accent', keen: 'bg-keen', maybe: 'bg-maybe' }

export default function CalendarView() {
  const { trip, days, today, ideas, cityOn } = useTrip()
  const desktop = useDesktop()
  const [selected, setSelected] = useState(() => (days.includes(today) ? today : days[0]))
  const [tab, setTab] = useState<'day' | 'pool'>('day')
  const [active, setActive] = useState<Idea | null>(null)
  const [editing, setEditing] = useState<Idea | null>(null)
  const [poolCity, setPoolCity] = useState('')
  const panel = useRef<HTMLDivElement>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  const inTrip = new Set(days)
  const first = addDays(days[0], -dow(days[0]))
  const last = addDays(days[days.length - 1], 6 - dow(days[days.length - 1]))
  const dates = Array.from({ length: diffDays(first, last) + 1 }, (_, i) => addDays(first, i))
  const weeks = Array.from({ length: dates.length / 7 }, (_, i) => dates.slice(i * 7, i * 7 + 7))
  const tripCities = [...new Set(days.map((d) => cityOn(d)).filter(Boolean))]

  const select = (d: string) => {
    setSelected(d)
    setTab('day')
    if (!desktop) setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50)
  }

  const pool = ideas.filter((i) => !i.scheduledDay && (!poolCity || i.city === poolCity)).sort((a, b) => b.createdAt - a.createdAt)
  const poolCities = [...new Set(ideas.filter((i) => !i.scheduledDay).map((i) => i.city))]

  const weekdays = (
    <div className="grid grid-cols-7 gap-1.5 px-0.5 pb-1.5 lg:gap-2" aria-hidden>
      {WEEKDAYS.map((w) => (
        <div key={w} className="text-center text-[11px] font-semibold tracking-wider text-muted uppercase">
          {desktop ? w : w[0]}
        </div>
      ))}
    </div>
  )

  let label = ''
  const calendar = (
    <div>
      <div className="flex flex-col gap-1.5 lg:gap-2">
        {weeks.map((week) => {
          const firstIn = week.find((d) => inTrip.has(d))
          const m = firstIn ? monthOf(firstIn) : ''
          const showLabel = m && m !== label
          if (m) label = m
          return (
            <div key={week[0]}>
              {showLabel && (
                <>
                  <h2 className="display mt-4 mb-3 text-2xl font-semibold">{m}</h2>
                  {weekdays}
                </>
              )}
              <div className="grid grid-cols-7 gap-1.5 lg:gap-2">
                {week.map((d) => (
                  <Cell key={d} date={d} inTrip={inTrip.has(d)} selected={d === selected} desktop={desktop} onSelect={select} />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      {tripCities.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          {tripCities.map((c) => (
            <span key={c} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: cityColor(c) }} /> {c}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="text-sm leading-none">✈️</span> Flight
          </span>
          <span className="flex items-center gap-1.5">
            <Icon name="bed" className="h-3.5 w-3.5" /> Hotel
          </span>
        </div>
      )}
    </div>
  )

  return (
    <DndContext
      autoScroll={AUTOSCROLL}
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={(e) => setActive(ideas.find((i) => i.id === e.active.id) ?? null)}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => {
        setActive(null)
        if (desktop) dropIdea(trip.id, ideas, e)
      }}
    >
      {desktop ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
          {calendar}
          <aside className="flex flex-col gap-3 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto">
            <div className="grid grid-cols-2 rounded-2xl border border-line bg-surface p-1">
              {(['day', 'pool'] as const).map((t) => (
                <button key={t} className={`min-h-9 rounded-xl text-sm font-semibold transition ${tab === t ? 'bg-surface3 text-fg' : 'text-muted'}`} onClick={() => setTab(t)}>
                  {t === 'day' ? 'Selected day' : `Idea pool (${ideas.filter((i) => !i.scheduledDay).length})`}
                </button>
              ))}
            </div>
            {tab === 'day' ? (
              <DayCard day={selected} />
            ) : (
              <div className="card p-4">
                <p className="mb-3 text-xs text-muted">Drag a card onto a day in the calendar.</p>
                <PoolPanel bare pool={pool} cities={poolCities} city={poolCity} setCity={setPoolCity} onEdit={setEditing} />
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {calendar}
          <div ref={panel}>
            <DayCard key={selected} day={selected} />
          </div>
        </div>
      )}

      <DragOverlay dropAnimation={{ duration: 160 }}>
        {active && (
          <div className="flex w-56 items-center gap-2 rounded-xl border border-accent bg-surface p-2 shadow-2xl">
            <IdeaThumb idea={active} size={28} />
            <span className="truncate text-sm font-semibold">{active.title}</span>
          </div>
        )}
      </DragOverlay>
      {editing && <IdeaForm idea={editing} onClose={() => setEditing(null)} />}
    </DndContext>
  )
}

function Cell({ date, inTrip, selected, desktop, onSelect }: { date: string; inTrip: boolean; selected: boolean; desktop: boolean; onSelect: (d: string) => void }) {
  const { trip, today, ideas, cityOn, flights, staysOn, weatherOn, trains } = useTrip()
  const [train, setTrain] = useState<Train | null>(null)
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}`, disabled: !inTrip || !desktop })
  if (!inTrip) {
    return <div className="min-h-14 rounded-2xl lg:min-h-[7.5rem]" aria-hidden><span className="block px-2 pt-1.5 text-xs text-muted">{+date.slice(8, 10)}</span></div>
  }
  const items = itemsOn(ideas, date)
  const city = cityOn(date)
  const fl = flightsOn(flights, date)
  const tr = trainsOn(trains, date)
  const w = weatherOn(date)
  const isToday = date === today
  const stays = staysOn(date)
  const max = desktop ? 3 : 0
  const extra = items.length - max

  return (
    <div
      ref={setNodeRef}
      onClick={() => onSelect(date)}
      className={`relative flex min-h-14 cursor-pointer flex-col overflow-hidden rounded-2xl border bg-surface p-1.5 text-left transition active:scale-[0.97] lg:min-h-[7.5rem] lg:p-2 ${
        selected ? 'border-accent ring-2 ring-accent/30' : isOver ? 'border-accent bg-surface2' : 'border-line lg:hover:border-surface3'
      }`}
    >
      <span className="absolute inset-x-0 top-0 h-1" style={{ background: cityColor(city, city ? 1 : 0.2) }} />
      <div className="mt-0.5 flex items-start justify-between gap-1">
        {/* the whole day can be clicked; this button is how a keyboard or screen reader picks it */}
        <button
          type="button"
          className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-sm font-bold ${isToday ? 'bg-fg text-bg' : ''}`}
          aria-pressed={selected}
          aria-label={`${fmtLong(date)}${city ? `, ${city}` : ''}, ${items.length} ${items.length === 1 ? 'plan' : 'plans'}`}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(date)
          }}
        >
          {+date.slice(8, 10)}
        </button>
        {desktop ? (
          <span className="flex items-center gap-1 text-[11px] text-muted">
            {w && <span title={`${w.hi}° / ${w.lo}°`}>{weatherIcon(w.code)}</span>}
            <span className="font-semibold">D{diffDays(trip.startDate, date) + 1}</span>
          </span>
        ) : (
          (fl.length > 0 || tr.length > 0) && <span className="text-[11px] leading-none">{fl.length > 0 && '✈️'}{tr.length > 0 && '🚆'}</span>
        )}
      </div>

      {desktop ? (
        <div className="mt-1 flex min-h-0 flex-1 flex-col gap-1">
          {city && (
            <span className="truncate text-[10px] font-semibold tracking-wide text-fg uppercase">
              {city}
            </span>
          )}
          {fl.map(({ flight, leg }) => (
            <span key={flight.id + leg} className="truncate rounded-md bg-accent/12 px-1.5 py-0.5 text-[11px] font-semibold text-accent">
              ✈ {flight.number} {leg === 'dep' ? flight.fromIata : flight.toIata}
            </span>
          ))}
          {tr.map((t) => (
            <button
              key={t.id}
              className="truncate rounded-md bg-surface2 px-1.5 py-0.5 text-left text-[11px] font-semibold lg:hover:bg-surface3"
              onClick={(e) => (e.stopPropagation(), setTrain(t))}
            >
              🚆 {t.from} → {t.to}
            </button>
          ))}
          {items.slice(0, max).map((i) => (
            <Chip key={i.id} idea={i} />
          ))}
          {extra > 0 && <span className="text-[11px] font-semibold text-muted">+{extra} more</span>}
          {stays.length > 0 && (
            <div className="mt-auto flex items-center gap-1">
              <StayLink name={stays[0].accommodation!} icon="h-3 w-3" className="rounded-md bg-surface2 px-1.5 py-1 text-[10px] font-medium text-fg lg:hover:bg-surface3" />
              {stays.length > 1 && <span className="shrink-0 text-[10px] font-semibold text-muted" title={stays.map((s) => s.accommodation).join(', ')}>+{stays.length - 1}</span>}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-auto flex flex-wrap items-center gap-0.5 pt-1">
          {items.slice(0, 5).map((i) => (
            <span key={i.id} className={`h-1.5 w-1.5 rounded-full ${dot[i.priority]}`} />
          ))}
          {items.length > 5 && <span className="text-[9px] leading-none text-muted">+</span>}
        </div>
      )}
      {train && (
        <div onClick={(e) => e.stopPropagation()}>
          <TrainSheet existing={train} onClose={() => setTrain(null)} />
        </div>
      )}
    </div>
  )
}

function Chip({ idea }: { idea: Idea }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: idea.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`flex cursor-grab items-center gap-1 truncate rounded-md bg-surface2 px-1.5 py-0.5 text-[11px] font-medium active:cursor-grabbing ${isDragging ? 'opacity-30' : ''} ${idea.done ? 'text-muted line-through' : ''}`}
      title={idea.title}
    >
      <span>{category(idea.category).icon}</span>
      <span className="truncate">{idea.title}</span>
    </div>
  )
}
