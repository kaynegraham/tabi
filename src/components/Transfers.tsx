import { useTrip } from '../trip'
import { fmtDay } from '../lib/dates'
import { fmtMins, transitUrl, type Transfer } from '../lib/trains'
import Icon from './Icon'

const icon = { city: '🚆', 'airport-in': '🛬', 'airport-out': '🛫' }

function TransferCard({ t }: { t: Transfer }) {
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface2 text-2xl">{icon[t.kind]}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tracking-[0.12em] text-accent uppercase">
            {fmtDay(t.date)}
            {t.mins && <span className="rounded-full bg-surface2 px-2.5 py-0.5 tracking-normal text-muted normal-case">{fmtMins(t.mins)}</span>}
          </div>
          <div className="display text-xl leading-tight font-semibold">
            {t.from} → {t.to}
          </div>
        </div>
      </div>
      {t.via ? <p className="text-sm">{t.via}</p> : <p className="text-sm text-muted">No ready-made notes for this one. The map link has live train times.</p>}
      {t.note && <p className="mt-1 text-sm text-muted">{t.note}</p>}
      <a className="btn btn-sm mt-4" href={transitUrl(t.mapsFrom, t.mapsTo)} target="_blank" rel="noreferrer">
        <Icon name="route" className="h-4 w-4" /> Live times in Google Maps
      </a>
    </div>
  )
}

// Compact line for a day card.
export function TransferRow({ t }: { t: Transfer }) {
  return (
    <a
      className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface2 px-3 py-2.5 transition active:scale-[0.99]"
      href={transitUrl(t.mapsFrom, t.mapsTo)}
      target="_blank"
      rel="noreferrer"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface3 text-lg">{icon[t.kind]}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {t.from} → {t.to}
        </span>
        <span className="block truncate text-xs text-muted">{[t.mins && fmtMins(t.mins), t.via].filter(Boolean).join(' · ') || 'Tap for live train times'}</span>
      </span>
      <Icon name="arrow" className="h-4 w-4 shrink-0 text-muted" />
    </a>
  )
}

export default function Transfers() {
  const { transfers, pack } = useTrip()
  const tips = pack?.transportTips ?? []
  return (
    <section>
      <h2 className="display mb-3 text-2xl font-semibold">Getting around</h2>
      {transfers.length === 0 ? (
        <p className="card border-dashed p-6 text-center text-sm text-muted">Trips between cities and to and from the airport appear here once you have stops and flights set.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {transfers.map((t) => (
            <TransferCard key={t.id} t={t} />
          ))}
        </div>
      )}
      {tips.length > 0 && (
      <details className="card group mt-4 p-5">
        <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
          Trains: good to know
          <Icon name="back" className="h-4 w-4 -rotate-90 transition group-open:rotate-90" />
        </summary>
        <p className="mt-3 text-xs text-muted">General guidance, not live data. Prices and rules change, so check before you travel.</p>
        <ul className="mt-3 flex flex-col gap-4">
          {tips.map((tip) => (
            <li key={tip.title}>
              <div className="font-semibold">{tip.title}</div>
              <div className="text-sm text-muted">{tip.text}</div>
            </li>
          ))}
        </ul>
      </details>
      )}
    </section>
  )
}
