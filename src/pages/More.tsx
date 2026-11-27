import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import Icon, { type IconName } from '../components/Icon'
import { plugins } from '../config'

// Clears the saved copy of the app so the newest version loads, for when a phone or browser is showing an old one.
async function refreshApp() {
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
  await Promise.all(regs.map((r) => r.unregister()))
  await Promise.all((await caches.keys()).filter((k) => !k.startsWith('tabi-map') && !k.startsWith('tabi-satellite')).map((k) => caches.delete(k)))
  location.reload()
}

const tools: { to: string; label: string; text: string; icon: IconName; emoji: string }[] = [
  { to: 'route', label: 'Route', text: 'Stops, hotels, flights and train transfers in date order.', icon: 'route', emoji: '🧭' },
  { to: 'recap', label: 'Trip recap', text: 'Places, distance, spend and photos turned into a story, with a shareable card.', icon: 'sparkle', emoji: '🎞️' },
  { to: 'photos', label: 'Photo bank', text: 'Shared photos sorted by category, with time, place and camera kept.', icon: 'camera', emoji: '📸' },
  { to: 'trains', label: 'Transport', text: 'Trains, buses and ferries with reservation numbers, seats and times. Scan a ticket to fill it in.', icon: 'route', emoji: '🚆' },
  { to: 'tidy', label: 'Tidy up ideas', text: 'Fix saved ideas in one go: addresses stuck on names, wrong categories, and pins in the wrong city.', icon: 'sparkle', emoji: '🧹' },
  { to: 'itinerary', label: 'Itinerary (PDF)', text: 'A printable plan: flights, where you are staying, bookings and a day by day. Save it as a PDF or print it.', icon: 'download', emoji: '🖨️' },
  { to: 'japan', label: 'Japan toolkit', text: 'Live earthquakes, sunset and golden hour, tax-free shopping and the nearest 7-Eleven ATM.', icon: 'pin', emoji: '🗾' },
  { to: 'tips', label: 'Tips and advice', text: 'Train advice, which review site to trust, eSIM links, the anti-hangover list. Add your own and sort it.', icon: 'ideas', emoji: '💡' },
  { to: 'ask', label: 'Ask Tabi', text: 'A copilot that knows your plan, the time and the weather. Rework the day in a sentence.', icon: 'sparkle', emoji: '🦊' },
  { to: 'lens', label: 'Lens', text: 'Snap a menu or sign: Japanese read, translated, allergens flagged.', icon: 'camera', emoji: '🔍' },
  { to: 'spots', label: 'Car spotter', text: 'Log the cars you see with a photo, place and a running tally. Mark rare finds.', icon: 'camera', emoji: '🏎️' },
  { to: 'people', label: 'People', text: 'Who is on the trip, and invite more.', icon: 'users', emoji: '👥' },
  { to: 'money', label: 'Money', text: 'Log spending, split it between you and see who owes who. Includes a yen converter.', icon: 'coin', emoji: '💴' },
  { to: 'journal', label: 'Trip log', text: 'Write a few lines and add photos each day. Shareable at the end.', icon: 'edit', emoji: '📓' },
  { to: 'packing', label: 'Packing', text: 'A Japan checklist you each tick off.', icon: 'check', emoji: '🧳' },
  { to: 'phrases', label: 'Japanese phrases', text: 'Show or play phrases for food, trains, hotels and emergencies. Works offline.', icon: 'chat', emoji: '🗣️' },
  { to: 'backup', label: 'Drive backup', text: 'Save your photos, trip log and plan to your own Google Drive.', icon: 'download', emoji: '☁️' },
  { to: 'offline', label: 'Offline', text: 'Download the map and check you are ready for no signal.', icon: 'download', emoji: '📶' },
]

export default function More() {
  const { trip } = useTrip()
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {tools.filter((t) => plugins.ai || !['ask', 'lens'].includes(t.to)).map((t) => (
        <Link key={t.to} to={`/t/${trip.id}/${t.to}`} className="card flex items-start gap-4 p-5 transition active:scale-[0.99] lg:hover:-translate-y-0.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-2xl">{t.emoji}</span>
          <span className="min-w-0 flex-1">
            <span className="display block text-xl font-semibold">{t.label}</span>
            <span className="block text-sm text-muted">{t.text}</span>
          </span>
          <Icon name="arrow" className="mt-1 h-5 w-5 text-muted" />
        </Link>
      ))}
      <div className="col-span-full mt-2 flex items-center justify-between gap-3 rounded-2xl border border-line p-4 text-sm text-muted">
        <span>Version {__BUILD__}</span>
        <button className="btn btn-sm" onClick={refreshApp}>
          Check for update
        </button>
      </div>
    </div>
  )
}
