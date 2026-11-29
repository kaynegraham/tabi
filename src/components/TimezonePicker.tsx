import { useMemo, useState } from 'react'
import Icon from './Icon'
import Sheet from './Sheet'

const ALL: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []

// "Asia/Ho_Chi_Minh" reads as "Ho Chi Minh, Asia"
export const zoneName = (z: string) => {
  const parts = z.split('/')
  const city = parts[parts.length - 1].replace(/_/g, ' ')
  return parts.length > 1 ? `${city}, ${parts[0].replace(/_/g, ' ')}` : city
}

function offset(z: string) {
  try {
    return new Intl.DateTimeFormat('en-AU', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? ''
  } catch {
    return ''
  }
}

// The time zone that decides what "today" is on the trip. Suggested zones (the trip's countries) come first.
export default function TimezoneField({ label, value, onChange, suggested = [], hint }: { label: string; value: string; onChange: (z: string) => void; suggested?: string[]; hint?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <span className="label">{label}</span>
      <button type="button" className="input flex min-h-14 w-full items-center gap-3 text-left" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Icon name="clock" className="h-5 w-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate">{zoneName(value)}</span>
        <span className="shrink-0 text-sm text-muted">{offset(value)}</span>
      </button>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
      {open && (
        <ZoneSheet
          title={label}
          value={value}
          suggested={suggested}
          onClose={() => setOpen(false)}
          onPick={(z) => {
            onChange(z)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function ZoneSheet({ title, value, suggested, onPick, onClose }: { title: string; value: string; suggested: string[]; onPick: (z: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const zones = ALL.includes(value) ? ALL : [value, ...ALL]
  const results = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/\s+/g, '_')
    if (!t) return zones
    return zones.filter((z) => z.toLowerCase().includes(t) || offset(z).toLowerCase().replace(/\s+/g, '_').includes(t))
  }, [q, zones])
  const top = [...new Set(suggested)].filter((z) => zones.includes(z))

  const row = (z: string) => (
    <button
      key={z}
      type="button"
      role="option"
      aria-selected={z === value}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${z === value ? 'bg-surface2' : 'lg:hover:bg-surface2'}`}
      onClick={() => onPick(z)}
    >
      <span className="min-w-0 flex-1 font-medium">{zoneName(z)}</span>
      <span className="shrink-0 text-sm text-muted">{offset(z)}</span>
      {z === value && <Icon name="check" className="h-5 w-5 text-accent" />}
    </button>
  )

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <input
          className="input min-h-13"
          type="search"
          autoFocus
          placeholder="Search a city or GMT+8"
          aria-label="Search time zones"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              e.preventDefault()
              onPick(results[0])
            }
          }}
        />
        <div role="listbox" aria-label="Time zones" className="-mx-1 flex max-h-[50dvh] flex-col overflow-y-auto">
          {!q.trim() && top.length > 0 && (
            <>
              <div className="kicker px-3 pb-1">For this trip</div>
              {top.map(row)}
              <div className="kicker px-3 pt-4 pb-1">All time zones</div>
            </>
          )}
          {results.map(row)}
          {results.length === 0 && <p className="px-3 py-4 text-sm text-muted">No time zone matches that. Try a big city nearby.</p>}
        </div>
      </div>
    </Sheet>
  )
}
