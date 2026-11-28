import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useTrip } from '../trip'
import { diffDays, fmtDay } from '../lib/dates'
import { itemsOn } from '../lib/schedule'
import { useDesktop } from '../lib/useDesktop'
import IdeaPicker from '../components/IdeaPicker'
import IdeaForm from '../components/IdeaForm'
import Icon from '../components/Icon'
import AutoPlan from '../components/AutoPlan'
import CalendarSheet from '../components/CalendarSheet'
import CalendarView from '../components/CalendarView'
import WeatherChip from '../components/WeatherChip'
import FlightRow, { flightsOn } from '../components/FlightRow'
import TripCheck from '../components/TripCheck'
import DayNote from '../components/DayNote'
import TrainSheet, { TrainRow, trainsOn } from '../components/TrainSheet'
import IdeaThumb from '../components/IdeaThumb'
import StayLink from '../components/StayLink'
import { AUTOSCROLL, CityPill, DayCard, PoolPanel, RainNote, RouteLink, SortableRow, collision, dropIdea } from '../components/dayParts'
import type { Idea, Train } from '../types'

type View = 'calendar' | 'board' | 'list'
const VIEW_KEY = 'tabi:days-view'

const views: { key: View; label: string; icon: 'calendar' | 'route' | 'ideas'; desktopOnly?: boolean }[] = [
  { key: 'calendar', label: 'Calendar', icon: 'calendar' },
  { key: 'board', label: 'Board', icon: 'route', desktopOnly: true },
  { key: 'list', label: 'List', icon: 'ideas' },
]

export default function Days() {
  const desktop = useDesktop()
  const [auto, setAuto] = useState(false)
  const [sync, setSync] = useState(false)
  const [view, setView] = useState<View>(() => {
    try {
      return (localStorage.getItem(VIEW_KEY) as View) || 'calendar'
    } catch {
      return 'calendar'
    }
  })
  const shown: View = view === 'board' && !desktop ? 'list' : view

  const choose = (v: View) => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // storage unavailable
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex rounded-2xl border border-line bg-surface p-1">
          {views
            .filter((v) => desktop || !v.desktopOnly)
            .map((v) => (
              <button
                key={v.key}
                className={`flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${shown === v.key ? 'bg-surface3 text-fg' : 'text-muted'}`}
                onClick={() => choose(v.key)}
              >
                <Icon name={v.icon} className="h-4 w-4" /> {v.label}
              </button>
            ))}
        </div>
        <span className="flex-1" />
        <button className="guest-hide btn btn-sm" onClick={() => setAuto(true)}>
          <Icon name="sparkle" className="h-4 w-4" /> Auto-fill days
        </button>
        <button className="btn btn-sm" onClick={() => setSync(true)}>
          <Icon name="calendar" className="h-4 w-4" /> Google Calendar
        </button>
      </div>
      <TripCheck />
      {shown === 'calendar' ? <CalendarView /> : shown === 'board' ? <Board /> : <DayList />}
      {auto && <AutoPlan onClose={() => setAuto(false)} />}
      {sync && <CalendarSheet onClose={() => setSync(false)} />}
    </>
  )
}

function DayList() {
  const { days, today } = useTrip()
  const todayRef = useRef<HTMLElement>(null)

  useEffect(() => {
    todayRef.current?.scrollIntoView({ block: 'start' })
  }, [])

  return (
    <div className="flex flex-col gap-4">
      {days.map((d) => (
        <DayCard key={d} day={d} refEl={d === today ? todayRef : undefined} />
      ))}
    </div>
  )
}

function Board() {
  const { trip, days, today, ideas, cityOn } = useTrip()
  const [picking, setPicking] = useState<string | null>(null)
  const [editing, setEditing] = useState<Idea | null>(null)
  const [active, setActive] = useState<Idea | null>(null)
  const [poolCity, setPoolCity] = useState('')
  const todayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    todayRef.current?.scrollIntoView({ inline: 'start', block: 'nearest' })
  }, [])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const pool = ideas
    .filter((i) => !i.scheduledDay && (!poolCity || i.city === poolCity))
    .sort((a, b) => b.createdAt - a.createdAt)
  const poolCities = [...new Set(ideas.filter((i) => !i.scheduledDay).map((i) => i.city))]

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      autoScroll={AUTOSCROLL}
      onDragStart={(e) => setActive(ideas.find((i) => i.id === e.active.id) ?? null)}
      onDragCancel={() => setActive(null)}
      onDragEnd={(e) => {
        setActive(null)
        dropIdea(trip.id, ideas, e)
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_21rem] items-start gap-6">
        <div className="-mx-2 flex gap-4 overflow-x-auto px-2 pb-4">
          {days.map((d) => (
            <DayColumn key={d} day={d} dayNo={diffDays(trip.startDate, d) + 1} city={cityOn(d)} isToday={d === today} refEl={d === today ? todayRef : undefined} onAdd={() => setPicking(d)} />
          ))}
        </div>

        <PoolPanel pool={pool} cities={poolCities} city={poolCity} setCity={setPoolCity} onEdit={setEditing} />
      </div>

      <DragOverlay dropAnimation={{ duration: 160 }}>
        {active && (
          <div className="flex w-64 items-center gap-3 rounded-2xl border border-accent bg-surface p-2.5 shadow-2xl">
            <IdeaThumb idea={active} size={38} />
            <span className="truncate font-semibold">{active.title}</span>
          </div>
        )}
      </DragOverlay>

      {picking && <IdeaPicker day={picking} onClose={() => setPicking(null)} />}
      {editing && <IdeaForm idea={editing} onClose={() => setEditing(null)} />}
    </DndContext>
  )
}

function DayColumn({
  day,
  dayNo,
  city,
  isToday,
  refEl,
  onAdd,
}: {
  day: string
  dayNo: number
  city: string
  isToday: boolean
  refEl?: React.Ref<HTMLDivElement>
  onAdd: () => void
}) {
  const { ideas, weatherOn, flights, staysOn, trains } = useTrip()
  const [train, setTrain] = useState<Train | 'new' | null>(null)
  const stays = staysOn(day)
  const items = itemsOn(ideas, day)
  const w = weatherOn(day)
  const todays = flightsOn(flights, day)
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` })

  return (
    <div
      ref={refEl}
      className={`card flex w-72 shrink-0 flex-col p-3 transition ${isToday ? 'border-accent/70 ring-4 ring-accent/10' : ''} ${isOver ? 'border-accent bg-surface2' : ''}`}
    >
      <div className="mb-3 flex items-start justify-between gap-2 px-1">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-bold tracking-[0.14em] text-muted">
            DAY {dayNo}
            {isToday && <span className="ml-2 text-accent">TODAY</span>}
          </div>
          <div className="display text-lg leading-tight font-semibold">{fmtDay(day)}</div>
          <WeatherChip w={w} className="mt-1 text-muted" />
          {stays.map((st) => (
            <div key={st.id} className="mt-1 flex min-w-0 text-xs text-muted">
              <StayLink name={st.accommodation!} />
            </div>
          ))}
        </div>
        <CityPill city={city} />
      </div>

      <DayNote day={day} compact />
      {todays.length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {todays.map(({ flight, leg }) => (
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
      <div ref={setNodeRef} className="flex min-h-28 flex-1 flex-col gap-2 rounded-2xl">
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {items.map((i) => (
            <SortableRow key={i.id} idea={i} />
          ))}
        </SortableContext>
        {items.length === 0 && <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-line px-4 text-center text-xs text-muted">Drop ideas here</div>}
      </div>

      {w?.wet && !w.typical && (
        <div className="mt-2">
          <RainNote items={items} day={day} />
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <button className="btn btn-ghost btn-sm flex-1 px-2 whitespace-nowrap text-muted lg:hover:bg-surface2 lg:hover:text-fg" onClick={onAdd}>
          <Icon name="plus" className="h-4 w-4" /> Add idea
        </button>
        <button className="btn btn-ghost btn-sm flex-1 px-2 whitespace-nowrap text-muted lg:hover:bg-surface2 lg:hover:text-fg" onClick={() => setTrain('new')}>
          🎫 Booking
        </button>
        <RouteLink items={items} day={day} compact />
      </div>
      {train && <TrainSheet existing={train === 'new' ? null : train} day={day} onClose={() => setTrain(null)} />}
    </div>
  )
}
