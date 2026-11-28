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
}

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
  { to: 'today', kanji: '今', label: 'Today', icon: 'sun', tab: true },
  { to: 'ideas', kanji: '案', label: 'Ideas', icon: 'ideas', tab: true },
  { to: 'days', kanji: '日', label: 'Days', icon: 'calendar', tab: true },
  { to: 'map', kanji: '図', label: 'Map', icon: 'map', tab: true },
  { to: 'route', kanji: '道', label: 'Route', icon: 'route', emoji: '🧭', text: 'Stops, hotels, flights and transfers in date order.' },
  { to: 'recap', kanji: '録', label: 'Recap', title: 'Trip recap', icon: 'sparkle', emoji: '🎞️', text: 'Places, distance, spend and photos turned into a story, with a shareable card.' },
  { to: 'photos', kanji: '写', label: 'Photos', title: 'Photo bank', icon: 'camera', emoji: '📸', text: 'Shared photos sorted by category, with time, place and camera kept.' },
  { to: 'money', kanji: '金', label: 'Money', icon: 'coin', emoji: '💰', text: 'Log spending, split it between you and see who owes who. Includes a currency converter.' },
  { to: 'journal', kanji: '記', label: 'Log', title: 'Trip log', icon: 'edit', emoji: '📓', text: 'Write a few lines and add photos each day. Shareable at the end.' },
  { to: 'packing', kanji: '荷', label: 'Packing', icon: 'check', emoji: '🧳', text: (c) => (c.country ? `A checklist for ${c.country.name} you each tick off.` : 'A checklist you each tick off.') },
  { to: 'itinerary', kanji: '程', label: 'Itinerary', title: 'Itinerary (PDF)', icon: 'download', emoji: '🖨️', text: 'A printable plan: flights, where you are staying, bookings and a day by day. Save it as a PDF or print it.' },
  {
    to: 'info',
    kanji: '便',
    label: (c) => (c.pack?.handyTitle ? c.pack.handyTitle.replace(/ toolkit$/, '') : 'Handy info'),
    title: (c) => c.pack?.handyTitle ?? 'Handy info',
    icon: 'pin',
    emoji: (c) => (c.country ? flag(c.country.code) : '🧭'),
    text: (c) => c.pack?.handyBlurb ?? 'Local time, sunset, money, plugs, emergency numbers and what is nearby.',
  },
  { to: 'trains', kanji: '乗', label: 'Transport', icon: 'route', emoji: '🚆', text: 'Trains, buses and ferries with reservation numbers, seats and times.' },
  { to: 'tips', kanji: '知', label: 'Tips', title: 'Tips and advice', icon: 'ideas', emoji: '💡', text: 'What to book, which apps to trust, local etiquette. Add your own and sort it.' },
  { to: 'tidy', kanji: '整', label: 'Tidy', title: 'Tidy up ideas', icon: 'sparkle', emoji: '🧹', moreOnly: true, text: 'Fix saved ideas in one go: addresses stuck on names, wrong categories, and pins in the wrong city.' },
  { to: 'ask', kanji: '問', label: 'Ask Tabi', icon: 'sparkle', emoji: '🦊', when: () => plugins.ai, text: 'A copilot that knows your plan, the time and the weather. Rework the day in a sentence.' },
  { to: 'lens', kanji: '訳', label: 'Lens', icon: 'camera', emoji: '🔍', when: () => plugins.ai, text: 'Snap a menu or sign: read, translated, allergens flagged.' },
  { to: 'spots', kanji: '車', label: 'Spotter', title: 'Car spotter', icon: 'camera', emoji: '🏎️', text: 'Log the cars you see with a photo, place and a running tally. Mark rare finds.' },
  { to: 'people', kanji: '人', label: 'People', icon: 'users', emoji: '👥', text: 'Who is on the trip, and invite more.' },
  {
    to: 'phrases',
    kanji: '話',
    label: 'Phrases',
    title: (c) => `${c.pack?.phrases?.language ?? ''} phrases`.trim(),
    icon: 'chat',
    emoji: '🗣️',
    when: (c) => Boolean(c.pack?.phrases),
    text: 'Show or play phrases for food, transport, hotels and emergencies. Works offline.',
  },
  { to: 'backup', kanji: '保', label: 'Backup', title: 'Drive backup', icon: 'download', emoji: '☁️', when: () => plugins.google, text: 'Save your photos, trip log and plan to your own Google Drive.' },
  { to: 'offline', kanji: '離', label: 'Offline', icon: 'download', emoji: '📶', text: 'Download the map and check you are ready for no signal.' },
]

const value = <T,>(v: T | ((c: Ctx) => T), c: Ctx) => (typeof v === 'function' ? (v as (c: Ctx) => T)(c) : v)

export function tripPages(c: Ctx): TripPage[] {
  return ENTRIES.filter((e) => !e.when || e.when(c)).map((e) => {
    const label = value(e.label, c)
    return {
      to: e.to,
      icon: e.icon,
      kanji: e.kanji,
      tab: e.tab,
      moreOnly: e.moreOnly,
      label,
      title: e.title ? value(e.title, c) : label,
      text: e.text ? value(e.text, c) : '',
      emoji: e.emoji ? value(e.emoji, c) : '',
    }
  })
}
