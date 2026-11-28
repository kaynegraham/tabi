import { Link } from 'react-router-dom'
import { useTrip } from '../trip'
import Icon from '../components/Icon'
import { bySection, tripPages } from '../lib/nav'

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
    <div className="flex flex-col gap-8">
      {bySection(tools).map((section) => (
        <section key={section.id}>
          <h2 className="kicker mb-1">{section.title}</h2>
          <div className="grid border-t border-line md:grid-cols-2 md:gap-x-10">
            {section.pages.map((t) => (
              <Link key={t.to} to={`/t/${trip.id}/${t.to}`} className="group flex items-start gap-4 border-b border-line py-4 transition active:opacity-70">
                <span className="kanji w-9 shrink-0 pt-0.5 text-center text-[1.6rem] leading-none text-muted transition group-hover:text-accent" aria-hidden>
                  {t.kanji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-medium">{t.title}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted">{t.text}</span>
                </span>
                <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      ))}
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>Version {__BUILD__}</span>
        <button className="btn btn-sm" onClick={refreshApp}>
          Check for update
        </button>
      </div>
    </div>
  )
}
