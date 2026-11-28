import type { IconName } from '../components/Icon'
import type { Country } from '../destinations/countries'
import type { DestinationPack } from '../destinations/types'
import { flag } from '../destinations/countries'
import { plugins } from '../config'

export interface TripPage {
  to: string
  label: string
  title: string
  text: string
  icon: IconName
  // one character that stands for the page in the tab bar, sidebar and title
  kanji: string
  emoji: string
  // the bottom tab bar on phones
  tab?: boolean
  // only on the More page, not in the sidebar
  moreOnly?: boolean
  section: Section
  // pages that need the room on a big screen (the calendar, the map)
  wide?: boolean
}

// The sidebar and the More page group pages under these headings, in this order.
export const SECTIONS = [
  { id: 'plan', title: 'Plan' },
  { id: 'memories', title: 'Money and memories' },
  { id: 'know', title: 'Know before you go' },
  { id: 'helpers', title: 'Helpers' },
  { id: 'group', title: 'Group' },
] as const
export type Section = (typeof SECTIONS)[number]['id']

interface Ctx {
  pack: DestinationPack | null
  country?: Country
}

type Entry = Omit<TripPage, 'title' | 'text' | 'label' | 'emoji'> & {
  label: string | ((c: Ctx) => string)
  title?: string | ((c: Ctx) => string)
  text?: string | ((c: Ctx) => string)
  emoji?: string | ((c: Ctx) => string)
  when?: (c: Ctx) => boolean
}

// Every trip page in sidebar order. Core pages, destination packs and plugins all add to this one list, so the sidebar,
// the More page and the tab bar never need editing by hand.
const ENTRIES: Entry[] = [
  { to: 'today', section: 'plan', kanji: '今', label: 'Today', icon: 'sun', tab: true },
  { to: 'ideas', section: 'plan', kanji: '案', label: 'Ideas', icon: 'ideas', tab: true },
  { to: 'days', section: 'plan', wide: true, kanji: '日', label: 'Days', icon: 'calendar', tab: true },
  { to: 'map', section: 'plan', wide: true, kanji: '図', label: 'Map', icon: 'map', tab: true },
  { to: 'route', section: 'plan', kanji: '道', label: 'Route', icon: 'route', emoji: '🧭', text: 'Stops, hotels, flights and transfers in date order.' },
  { to: 'recap', section: 'memories', kanji: '録', label: 'Recap', title: 'Trip recap', icon: 'sparkle', emoji: '🎞️', text: 'Places, distance, spend and photos turned into a story, with a shareable card.' },
  { to: 'photos', section: 'memories', kanji: '写', label: 'Photos', title: 'Photo bank', icon: 'camera', emoji: '📸', text: 'Shared photos sorted by category, with time, place and camera kept.' },
  { to: 'money', section: 'memories', kanji: '金', label: 'Money', icon: 'coin', emoji: '💰', text: 'Log spending, split it between you and see who owes who. Includes a currency converter.' },
  { to: 'journal', section: 'memories', kanji: '記', label: 'Log', title: 'Trip log', icon: 'edit', emoji: '📓', text: 'Write a few lines and add photos each day. Shareable at the end.' },
  { to: 'packing', section: 'know', kanji: '荷', label: 'Packing', icon: 'check', emoji: '🧳', text: (c) => (c.country ? `A checklist for ${c.country.name} you each tick off.` : 'A checklist you each tick off.') },
  { to: 'itinerary', section: 'know', kanji: '程', label: 'Itinerary', title: 'Itinerary (PDF)', icon: 'download', emoji: '🖨️', text: 'A printable plan: flights, where you are staying, bookings and a day by day. Save it as a PDF or print it.' },
  {
    to: 'info', section: 'know',
    kanji: '便',
    label: (c) => (c.pack?.handyTitle ? c.pack.handyTitle.replace(/ toolkit$/, '') : 'Handy info'),
    title: (c) => c.pack?.handyTitle ?? 'Handy info',
    icon: 'pin',
    emoji: (c) => (c.country ? flag(c.country.code) : '🧭'),
    text: (c) => c.pack?.handyBlurb ?? 'Local time, sunset, money, plugs, emergency numbers and what is nearby.',
  },
  { to: 'trains', section: 'plan', kanji: '乗', label: 'Transport', icon: 'route', emoji: '🚆', text: 'Trains, buses and ferries with reservation numbers, seats and times.' },
  { to: 'tips', section: 'know', kanji: '知', label: 'Tips', title: 'Tips and advice', icon: 'ideas', emoji: '💡', text: 'What to book, which apps to trust, local etiquette. Add your own and sort it.' },
  { to: 'tidy', section: 'helpers', kanji: '整', label: 'Tidy', title: 'Tidy up ideas', icon: 'sparkle', emoji: '🧹', moreOnly: true, text: 'Fix saved ideas in one go: addresses stuck on names, wrong categories, and pins in the wrong city.' },
  { to: 'ask', section: 'helpers', kanji: '問', label: 'Ask Tabi', icon: 'sparkle', emoji: '🦊', when: () => plugins.ai, text: 'A copilot that knows your plan, the time and the weather. Rework the day in a sentence.' },
  { to: 'lens', section: 'helpers', kanji: '訳', label: 'Lens', icon: 'camera', emoji: '🔍', when: () => plugins.ai, text: 'Snap a menu or sign: read, translated, allergens flagged.' },
  { to: 'spots', section: 'memories', kanji: '車', label: 'Spotter', title: 'Car spotter', icon: 'camera', emoji: '🏎️', text: 'Log the cars you see with a photo, place and a running tally. Mark rare finds.' },
  { to: 'people', section: 'group', kanji: '人', label: 'People', icon: 'users', emoji: '👥', text: 'Who is on the trip, and invite more.' },
  {
    to: 'phrases', section: 'know',
    kanji: '話',
    label: 'Phrases',
    title: (c) => `${c.pack?.phrases?.language ?? ''} phrases`.trim(),
    icon: 'chat',
    emoji: '🗣️',
    when: (c) => Boolean(c.pack?.phrases),
    text: 'Show or play phrases for food, transport, hotels and emergencies. Works offline.',
  },
  { to: 'backup', section: 'helpers', kanji: '保', label: 'Backup', title: 'Drive backup', icon: 'download', emoji: '☁️', when: () => plugins.google, text: 'Save your photos, trip log and plan to your own Google Drive.' },
  { to: 'offline', section: 'know', kanji: '離', label: 'Offline', icon: 'download', emoji: '📶', text: 'Download the map and check you are ready for no signal.' },
]

// Sidebar order: by section, then this order inside it. Pages not listed here go to the end of their section.
const ORDER = ['today', 'ideas', 'days', 'map', 'route', 'trains', 'money', 'photos', 'journal', 'recap', 'spots', 'info', 'phrases', 'tips', 'packing', 'offline', 'itinerary', 'ask', 'lens', 'backup', 'tidy', 'people']
const rank = (e: Entry) => SECTIONS.findIndex((x) => x.id === e.section) * 100 + (ORDER.includes(e.to) ? ORDER.indexOf(e.to) : 99)

const value = <T,>(v: T | ((c: Ctx) => T), c: Ctx) => (typeof v === 'function' ? (v as (c: Ctx) => T)(c) : v)

export function tripPages(c: Ctx): TripPage[] {
  return [...ENTRIES].sort((a, b) => rank(a) - rank(b)).filter((e) => !e.when || e.when(c)).map((e) => {
    const label = value(e.label, c)
    return {
      to: e.to,
      icon: e.icon,
      kanji: e.kanji,
      tab: e.tab,
      moreOnly: e.moreOnly,
      section: e.section,
      wide: e.wide,
      label,
      title: e.title ? value(e.title, c) : label,
      text: e.text ? value(e.text, c) : '',
      emoji: e.emoji ? value(e.emoji, c) : '',
    }
  })
}

// Pages under their section headings, leaving out empty sections.
export const bySection = (pages: TripPage[]) =>
  SECTIONS.map((x) => ({ ...x, pages: pages.filter((p) => p.section === x.id) })).filter((x) => x.pages.length > 0)
