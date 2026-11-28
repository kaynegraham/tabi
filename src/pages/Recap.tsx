import { useMemo, useState } from 'react'
import { useTrip } from '../trip'
import { fmtDay, fmtRange } from '../lib/dates'
import { recap } from '../lib/recap'
import { usePhotos } from '../lib/usePhotos'
import { photoIcon } from '../lib/photoCategories'
import { shareImage, summaryCard } from '../lib/cards'
import { toast } from '../lib/toast'
import Icon from '../components/Icon'
import { viewBlob } from '../lib/photoStore'

// The Yamanote Line loop around Tokyo is 34.5 km
const YAMANOTE_KM = 34.5

const tint = (h: number) => ({ background: `linear-gradient(160deg, hsl(${h} 26% 30%), hsl(${h + 18} 24% 42%))` })

function Slide({ hue, kicker, children }: { hue: number; kicker: string; children: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-[2rem] p-6 text-white lg:p-8" style={tint(hue)}>
      <div className="text-xs font-semibold tracking-[0.16em] uppercase opacity-80">{kicker}</div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

const Big = ({ children }: { children: React.ReactNode }) => <div className="display text-7xl leading-none font-semibold lg:text-8xl">{children}</div>
const Small = ({ children }: { children: React.ReactNode }) => <p className="mt-3 text-lg opacity-90">{children}</p>

export default function Recap() {
  const { trip, days, today, ideas, expenses, entries, cityOn, money } = useTrip()
  const fmtHome = money.home
  const fmtLocal = money.local
  const { photos } = usePhotos(trip.id)
  const [busy, setBusy] = useState(false)
  const r = useMemo(() => recap({ days, today, ideas, expenses, photos, entries, cityOn, pair: money.pair }), [days, today, ideas, expenses, photos, entries, cityOn, money.pair])

  if (r.daysSoFar === 0) {
    return (
      <div className="card flex flex-col items-center gap-2 p-12 text-center">
        <span className="text-5xl">🎞️</span>
        <h2 className="display text-2xl font-semibold">Your recap builds as you travel</h2>
        <p className="max-w-sm text-muted">From day one Tabi counts places, distance, spend and photos and turns them into a story you can share.</p>
      </div>
    )
  }

  const share = async () => {
    setBusy(true)
    try {
      const lines = [
        { big: String(r.placesDone), label: r.placesDone === 1 ? 'place done' : 'places done' },
        { big: `${Math.round(r.hopKm)} km`, label: 'between stops' },
        { big: String(r.cities.length), label: r.cities.length === 1 ? 'city' : 'cities' },
        { big: String(r.photos), label: 'photos' },
        { big: fmtHome(r.spendHome), label: 'spent' },
        { big: String(r.daysSoFar), label: r.daysSoFar === 1 ? 'day' : 'days' },
      ]
      const hero = photos.find((p) => p.category !== 'Signs & menus')
      const img = await summaryCard(trip.name, fmtRange(trip.startDate, trip.endDate), lines, hero ? await viewBlob(trip.id, hero).catch(() => hero.thumb) : undefined)
      await shareImage(img, 'tabi-recap.jpg', trip.name)
    } catch {
      toast('Could not make the card', 'error')
    }
    setBusy(false)
  }

  const mosaic = photos.slice(0, 6)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <Slide hue={8} kicker="Your trip so far">
        <h2 className="display text-4xl leading-tight font-semibold lg:text-5xl">{trip.name}</h2>
        <Small>
          {fmtRange(trip.startDate, trip.endDate)} · day {r.daysSoFar} of {days.length}
        </Small>
        {r.cities.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{r.cities.map((c) => <span key={c} className="rounded-full bg-black/25 px-3.5 py-1.5 text-sm font-semibold">{c}</span>)}</div>}
      </Slide>

      <Slide hue={150} kicker="Places">
        <Big>{r.placesDone}</Big>
        <Small>
          {r.placesDone === 1 ? 'place ticked off' : 'places ticked off'}
          {r.placesPlanned > r.placesDone ? `, ${r.placesPlanned - r.placesDone} still to come` : ''}.
        </Small>
        {r.busiest && (
          <p className="mt-2 text-sm opacity-85">
            Biggest day: {fmtDay(r.busiest.day)} with {r.busiest.n}.
          </p>
        )}
      </Slide>

      {r.hopKm >= 1 && (
        <Slide hue={215} kicker="On the move">
          <Big>{Math.round(r.hopKm)} km</Big>
          <Small>
            between your stops, as the crow flies.
            {r.hopKm >= YAMANOTE_KM * 1.5
              ? ` That is about ${Math.round(r.hopKm / YAMANOTE_KM)} laps of the Yamanote Line.`
              : r.hopKm >= YAMANOTE_KM * 0.75
                ? ' That is about one lap of the Yamanote Line.'
                : ''}
          </Small>
        </Slide>
      )}

      {expenses.length > 0 && (
        <Slide hue={280} kicker="Money">
          <Big>{fmtHome(r.spendHome)}</Big>
          <Small>
            {money.pair.local !== money.pair.home && `${fmtLocal(r.spendLocal)} in total, `}about {fmtHome(r.perDayHome)} a day.
          </Small>
          {r.topSpend && (
            <p className="mt-2 text-sm opacity-90">
              Most went on {r.topSpend.icon} {r.topSpend.label.toLowerCase()} ({fmtHome(r.topSpend.fmtHome)}).
            </p>
          )}
          {r.priciest && (
            <p className="mt-1 text-sm opacity-90">
              Biggest single spend: {r.priciest.title}, {fmtHome(r.priciest.fmtHome)}.
            </p>
          )}
        </Slide>
      )}

      {r.photos > 0 && (
        <Slide hue={32} kicker="Photos">
          <Big>{r.photos}</Big>
          <Small>
            {r.topPhotoCategory ? `Mostly ${photoIcon(r.topPhotoCategory[0])} ${r.topPhotoCategory[0].toLowerCase()} (${r.topPhotoCategory[1]}).` : ''}{' '}
            {r.photosBy.length > 1 ? r.photosBy.map(([n, c]) => `${n} ${c}`).join(', ') + '.' : ''}
          </Small>
          <div className="mt-4 grid grid-cols-3 gap-1.5">
            {mosaic.map((p) => (
              <img key={p.id} src={p.thumb} alt="" className="aspect-square rounded-xl object-cover" />
            ))}
          </div>
        </Slide>
      )}

      {r.entries > 0 && (
        <Slide hue={330} kicker="Trip log">
          <Big>{r.words.toLocaleString()}</Big>
          <Small>
            words across {r.entries} {r.entries === 1 ? 'entry' : 'entries'}
            {r.topMood ? `, mostly feeling ${r.topMood[0]}` : ''}.
          </Small>
        </Slide>
      )}

      <button className="btn btn-primary min-h-14 text-base" disabled={busy} onClick={share}>
        <Icon name="download" /> {busy ? 'Making your card…' : 'Share a recap card'}
      </button>
    </div>
  )
}
