import { useBroadcast } from '../lib/liveLocation'
import { useEffect, useState } from 'react'
import { prefetchTabs } from '../lib/prefetch'
import { Link, NavLink, Outlet, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { displayName, useAuth } from '../auth'
import { TripProvider, useTrip } from '../trip'
import { diffDays, fmtDay, fmtRange } from '../lib/dates'
import IdeaForm, { type IdeaPrefill } from '../components/IdeaForm'
import InviteSheet from '../components/InviteSheet'
import EditTripSheet from '../components/EditTripSheet'
import Icon, { type IconName } from '../components/Icon'
import Logo from '../components/Logo'
import Avatar from '../components/Avatar'
import CalendarBanner from '../components/CalendarBanner'
import { saveMember } from '../lib/db'
import { useOnline } from '../lib/useOnline'
import { plugins } from '../config'

type Tab = { to: string; label: string; icon: IconName }

// Everything that has its own page, in sidebar order.
const pages: Tab[] = [
  { to: 'today', label: 'Today', icon: 'sun' },
  { to: 'ideas', label: 'Ideas', icon: 'ideas' },
  { to: 'days', label: 'Days', icon: 'calendar' },
  { to: 'map', label: 'Map', icon: 'map' },
  { to: 'route', label: 'Route', icon: 'route' },
  { to: 'recap', label: 'Recap', icon: 'sparkle' },
  { to: 'photos', label: 'Photos', icon: 'camera' },
  { to: 'money', label: 'Money', icon: 'coin' },
  { to: 'journal', label: 'Log', icon: 'edit' },
  { to: 'packing', label: 'Packing', icon: 'check' },
  { to: 'itinerary', label: 'Itinerary', icon: 'download' },
  { to: 'japan', label: 'Japan', icon: 'pin' },
  { to: 'trains', label: 'Transport', icon: 'route' },
  { to: 'tips', label: 'Tips', icon: 'ideas' },
  { to: 'ask', label: 'Ask Tabi', icon: 'sparkle' },
  { to: 'lens', label: 'Lens', icon: 'camera' },
  { to: 'spots', label: 'Spotter', icon: 'camera' },
  { to: 'people', label: 'People', icon: 'users' },
  { to: 'phrases', label: 'Phrases', icon: 'chat' },
  { to: 'backup', label: 'Backup', icon: 'download' },
  { to: 'offline', label: 'Offline', icon: 'download' },
]

// Pages where adding an idea makes sense. Elsewhere (packing, money, backup and so on) the button would be out of place.
const canAddIdea = ['today', 'ideas', 'days', 'map']
const AI_PAGES = ['ask', 'lens']
const shown = (to: string) => plugins.ai || !AI_PAGES.includes(to)

// The bottom bar on a phone has room for fewer: the rest live under More.
const tabs: Tab[] = [...pages.filter((p) => ['today', 'ideas', 'days', 'map'].includes(p.to)), { to: 'more', label: 'More', icon: 'more' }]
const titles = [...pages, { to: 'more', label: 'More', icon: 'more' as IconName }]

export default function TripLayout() {
  const { tripId } = useParams()
  return (
    <TripProvider tripId={tripId!}>
      <Broadcast tripId={tripId!} />
      <Shell />
    </TripProvider>
  )
}

function Broadcast({ tripId }: { tripId: string }) {
  const { user } = useAuth()
  useBroadcast(tripId, user!.uid)
  return null
}

function Shell() {
  const { trip, today, cityOn, stops, ideas, days, members } = useTrip()
  const { user, signOut } = useAuth()
  const guest = Boolean(user?.isAnonymous)
  const online = useOnline()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.has('add'))
  const [prefill] = useState<IdeaPrefill | undefined>(() =>
    params.has('add') ? { title: params.get('title') ?? '', mapsUrl: params.get('maps') ?? '', link: params.get('link') ?? '' } : undefined,
  )
  const [sharing, setSharing] = useState(false)
  const [editing, setEditing] = useState(false)

  const lastCity = (() => {
    try {
      return localStorage.getItem(`tabi:city:${trip.id}`) ?? ''
    } catch {
      return ''
    }
  })()
  const defaultCity = cityOn(today) || lastCity || stops[0]?.city || ''

  const page = pathname.split('/').filter(Boolean).pop() ?? 'today'
  const planned = ideas.filter((i) => i.scheduledDay).length
  const subtitle: Record<string, string> = {
    today: fmtDay(today),
    ideas: `${ideas.length - planned} in the pool · ${planned} planned`,
    days: `${days.length} days · ${fmtRange(trip.startDate, trip.endDate)}`,
    route: `${stops.length} ${stops.length === 1 ? 'stop' : 'stops'}`,
    map: 'Ideas, hotels and your routes',
    recap: 'Your trip in numbers',
    photos: 'Your shared photo bank',
    money: 'Split costs and convert yen',
    journal: 'Your trip, day by day',
    packing: 'Tick off what you have packed',
    itinerary: 'Print or save a PDF',
    tidy: 'Fix saved ideas in one go',
    japan: 'Quakes, sun times, tax-free, nearby',
    trains: 'Trains, buses and bookings',
    tips: 'Advice and tricks, sorted',
    ask: 'Your trip copilot',
    lens: 'Snap and translate',
    spots: 'Log the cars you see',
    people: 'Who is on this trip',
    phrases: 'Works offline',
    backup: 'Keep a copy in your Google Drive',
    offline: 'Save the map and check you are ready',
    more: 'Tools for the trip',
  }
  const title = titles.find((t) => t.to === page)?.label ?? ''
  const name = displayName(user!)
  const me = members.find((m) => m.id === user!.uid)
  useEffect(() => prefetchTabs(), [])
  useEffect(() => {
    if (!user!.isAnonymous && (!me?.saved || (!me.nick && me.name !== name))) saveMember(trip.id, user!.uid, name)
  }, [me?.saved, me?.name, me?.nick, name, trip.id, user])
  const length = diffDays(trip.startDate, trip.endDate) + 1

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[18rem_1fr]">
      <aside className="glass sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line p-5 lg:flex">
        <Link to="/" className="flex items-center gap-3 rounded-2xl p-1 transition lg:hover:opacity-80">
          <Logo size={34} />
          <span className="display text-2xl font-semibold">Tabi</span>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Trip</div>
          <div className="mt-1 flex items-start justify-between gap-2">
            <div className="display text-xl leading-tight font-semibold">{trip.name}</div>
            {!guest && (
              <button className="btn btn-icon btn-ghost btn-sm -mt-1 -mr-2 shrink-0" onClick={() => setEditing(true)} aria-label="Edit trip details">
                <Icon name="edit" className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-1 text-sm text-muted">
            {fmtRange(trip.startDate, trip.endDate)} · {length} days
          </div>
        </div>

        <nav className="flex flex-col gap-1">
          {pages.filter((t) => shown(t.to)).map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl px-4 py-3 font-medium transition ${
                  isActive ? 'bg-accent/12 text-accent' : 'text-muted lg:hover:bg-surface2 lg:hover:text-fg'
                }`
              }
            >
              <Icon name={t.icon} />
              {t.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-2">
          {canAddIdea.includes(page) && !user?.isAnonymous && (
            <button className="btn btn-primary min-h-12" onClick={() => setAdding(true)}>
              <Icon name="plus" /> Add idea
            </button>
          )}
          {!guest && (
            <button className="btn" onClick={() => setSharing(true)}>
              <Icon name="userPlus" /> Invite
            </button>
          )}
          <div className="mt-2 flex items-center gap-3 rounded-2xl p-2">
            <Avatar name={name} size={34} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{name}</div>
              <div className="text-xs text-muted">{online ? 'Online' : 'Offline'}</div>
            </div>
            <button className="btn btn-icon btn-ghost btn-sm" onClick={signOut} aria-label="Sign out">
              <Icon name="logout" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="glass sticky top-0 z-30 flex items-center gap-3 border-b border-line px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:hidden">
          <Link to="/" className="btn btn-icon btn-sm" aria-label="All trips">
            <Icon name="back" className="h-5 w-5" />
          </Link>
          <button className="min-w-0 flex-1 text-left" onClick={() => !guest && setEditing(true)} aria-label={guest ? undefined : 'Edit trip details'}>
            <div className="display truncate text-lg leading-tight font-semibold">{trip.name}</div>
            <div className="flex items-center gap-1 text-xs text-muted">
              {fmtRange(trip.startDate, trip.endDate)}
              {!guest && <Icon name="edit" className="h-3 w-3" />}
            </div>
          </button>
          {!guest && (
            <button className="btn btn-icon btn-sm" onClick={() => setSharing(true)} aria-label="Invite">
              <Icon name="userPlus" className="h-4 w-4" />
            </button>
          )}
        </header>

        <CalendarBanner />

        <main className="mx-auto w-full max-w-2xl px-4 pb-44 pt-5 lg:max-w-none lg:px-10 lg:pb-16 lg:pt-10">
          <div className="mb-6 lg:mb-8">
            <h1 className="display text-4xl font-semibold lg:text-5xl">{title}</h1>
            <p className="mt-1 text-muted">{subtitle[page]}</p>
          </div>
          <Outlet />
        </main>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-2xl justify-end px-4 lg:hidden" hidden={!canAddIdea.includes(page) || user?.isAnonymous}>
        <button
          className="btn btn-primary pointer-events-auto h-14 rounded-full pr-6 pl-5 text-base shadow-xl"
          onClick={() => setAdding(true)}
        >
          <Icon name="plus" className="h-6 w-6" /> Add
        </button>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.6rem+env(safe-area-inset-bottom))] lg:hidden">
        <div className="glass mx-auto grid max-w-md grid-cols-5 rounded-[1.75rem] border border-line p-1.5 shadow-2xl">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition active:scale-95 ${
                  isActive ? 'bg-accent/15 text-accent' : 'text-muted'
                }`
              }
            >
              <Icon name={t.icon} className="h-[22px] w-[22px]" />
              {t.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {adding && (
        <IdeaForm
          defaultCity={defaultCity}
          initial={prefill}
          onClose={() => {
            setAdding(false)
            if (params.has('add')) setParams({}, { replace: true })
          }}
        />
      )}
      {sharing && <InviteSheet onClose={() => setSharing(false)} />}
      {editing && <EditTripSheet onClose={() => setEditing(false)} />}
    </div>
  )
}
