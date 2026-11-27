import { useState } from 'react'
import { fmtLong, todayIn } from '../lib/dates'
import Icon from './Icon'
import Sheet from './Sheet'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

// Our own month grid, so it looks and behaves the same on every phone and desktop browser.
export default function DatePicker({
  title,
  value,
  min,
  start: opensOn,
  onPick,
  onClose,
}: {
  title: string
  value: string
  min?: string
  start?: string
  onPick: (d: string) => void
  onClose: () => void
}) {
  const start = value || min || opensOn || todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [year, setYear] = useState(+start.slice(0, 4))
  const [month, setMonth] = useState(+start.slice(5, 7) - 1)
  const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone)

  const first = new Date(Date.UTC(year, month, 1)).getUTCDay()
  const lead = (first + 6) % 7
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const cells = [...Array(lead).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)]

  const step = (n: number) => {
    const d = new Date(Date.UTC(year, month + n, 1))
    setYear(d.getUTCFullYear())
    setMonth(d.getUTCMonth())
  }
  const years = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() - 1 + i)
  if (!years.includes(year)) years.push(year)

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="mb-4 flex items-center gap-2">
        <button type="button" className="btn btn-icon" onClick={() => step(-1)} aria-label="Previous month">
          <Icon name="back" className="h-5 w-5" />
        </button>
        <select className="input min-h-11 flex-1 py-0 font-semibold" value={month} onChange={(e) => setMonth(+e.target.value)} aria-label="Month">
          {MONTHS.map((m, i) => (
            <option key={m} value={i}>
              {m}
            </option>
          ))}
        </select>
        <select className="input min-h-11 w-28 py-0 font-semibold" value={year} onChange={(e) => setYear(+e.target.value)} aria-label="Year">
          {years.sort().map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <button type="button" className="btn btn-icon" onClick={() => step(1)} aria-label="Next month">
          <Icon name="back" className="h-5 w-5 rotate-180" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK.map((w, i) => (
          <div key={i} className="py-1 text-xs font-semibold text-muted">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />
          const date = iso(year, month, d)
          const off = Boolean(min && date < min)
          const on = date === value
          return (
            <button
              key={i}
              type="button"
              aria-label={fmtLong(date)}
              aria-pressed={on}
              disabled={off}
              className={`aspect-square rounded-2xl text-base font-medium transition active:scale-90 disabled:opacity-25 ${
                on ? 'text-accent-fg' : date === today ? 'border border-accent/60' : 'lg:hover:bg-surface2'
              }`}
              style={on ? { background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' } : undefined}
              onClick={() => {
                onPick(date)
                onClose()
              }}
            >
              {d}
            </button>
          )
        })}
      </div>
      {value && <p className="mt-4 text-center text-sm text-muted">{fmtLong(value)}</p>}
    </Sheet>
  )
}
