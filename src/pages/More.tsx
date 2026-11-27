import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import Icon from '../components/Icon'
import { tripPages } from '../lib/nav'

// Clears the saved copy of the app so the newest version loads, for when a phone or browser is showing an old one.
async function refreshApp() {
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? []
  await Promise.all(regs.map((r) => r.unregister()))
  await Promise.all((await caches.keys()).filter((k) => !k.startsWith('tabi-map') && !k.startsWith('tabi-satellite')).map((k) => caches.delete(k)))
  location.reload()
}


export default function More() {
  const { trip, pack, country } = useTrip()
  const tools = tripPages({ pack, country }).filter((p) => !p.tab)
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {tools.map((t) => (
        <Link key={t.to} to={`/t/${trip.id}/${t.to}`} className="card flex items-start gap-4 p-5 transition active:scale-[0.99] lg:hover:-translate-y-0.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-2xl">{t.emoji}</span>
          <span className="min-w-0 flex-1">
            <span className="display block text-xl font-semibold">{t.title}</span>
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
