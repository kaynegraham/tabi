import { useEffect, useState } from 'react'
import { japaneseFor, type JapaneseText } from './japanese'
import { searchUrl } from '../../lib/maps'
import { toast } from '../../lib/toast'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'

// Big Japanese text to show a taxi driver or staff member.
export default function JapaneseCard({ name, lat, lon, onClose }: { name: string; lat: number; lon: number; onClose: () => void }) {
  const [ja, setJa] = useState<JapaneseText | null>(null)
  const [big, setBig] = useState(false)

  useEffect(() => {
    const ac = new AbortController()
    japaneseFor(name, lat, lon, ac.signal).then((r) => !ac.signal.aborted && setJa(r))
    return () => ac.abort()
  }, [name, lat, lon])

  const lines = [ja?.name, ja?.postcode, ja?.address].filter(Boolean) as string[]
  const text = lines.join('\n')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied')
    } catch {
      toast('Could not copy', 'error')
    }
  }

  if (big && text) {
    return (
      <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-8 bg-white p-8 text-center text-black" onClick={() => setBig(false)}>
        {lines.map((l, i) => (
          <p key={i} className={i === 0 && ja?.name ? 'text-5xl leading-snug font-bold' : 'text-3xl leading-snug'}>
            {l}
          </p>
        ))}
        <p className="text-4xl font-bold">この住所までお願いします</p>
        <p className="text-sm text-neutral-500">Tap anywhere to close</p>
      </div>
    )
  }

  return (
    <Sheet title="Show in Japanese" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">{name}</p>
      {ja === null ? (
        <div className="h-40 animate-pulse rounded-2xl bg-surface2" />
      ) : text ? (
        <div className="rounded-2xl bg-white p-6 text-center text-black">
          {lines.map((l, i) => (
            <p key={i} className={i === 0 && ja.name ? 'mb-2 text-3xl leading-snug font-bold' : 'text-xl leading-snug'}>
              {l}
            </p>
          ))}
          <p className="mt-4 text-lg font-semibold">この住所までお願いします</p>
          <p className="text-xs text-neutral-500">Please take me to this address</p>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Could not find Japanese text for this place. Check your connection and try again, or show the pin in Google Maps instead.</p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button className="btn min-h-12" disabled={!text} onClick={() => setBig(true)}>
          <Icon name="expand" className="h-4 w-4" /> Full screen
        </button>
        <button className="btn min-h-12" disabled={!text} onClick={copy}>
          <Icon name="copy" className="h-4 w-4" /> Copy
        </button>
      </div>
      <a className="btn mt-3 min-h-12 w-full" href={searchUrl(`${lat},${lon}`)} target="_blank" rel="noreferrer">
        <Icon name="pin" className="h-4 w-4" /> Open the pin in Google Maps
      </a>
      <p className="mt-3 text-xs text-muted">Taken from map data, so a block number can be missing. If the driver looks unsure, show the map pin too.</p>
    </Sheet>
  )
}
