import { useMemo, useState } from 'react'
import { COUNTRIES, POPULAR, country as countryOf, flag, type Country } from '../destinations/countries'
import Icon from './Icon'
import Sheet from './Sheet'

const RECENT_KEY = 'tabi:recent-countries'
const BY_NAME = [...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name))

function recent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

function remember(codes: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([...new Set([...codes, ...recent()])].slice(0, 6)))
  } catch {
    // storage unavailable
  }
}

const pop = (c: Country) => (POPULAR.includes(c.code) ? POPULAR.indexOf(c.code) : POPULAR.length)

// Best matches first: the name starts with what was typed, then a word in it does, then the code or currency matches.
function search(q: string): Country[] {
  const t = q.trim().toLowerCase()
  if (!t) return BY_NAME
  const score = (c: Country) => {
    const name = c.name.toLowerCase()
    if (name.startsWith(t)) return 0
    if (name.split(/[\s-]+/).some((w) => w.startsWith(t))) return 1
    if (c.code.toLowerCase() === t || c.currency.toLowerCase() === t) return 2
    if (name.includes(t) || c.language.toLowerCase().includes(t)) return 3
    return 9
  }
  return BY_NAME.map((c) => [c, score(c)] as const)
    .filter(([, s]) => s < 9)
    // on a tie the more travelled-to country wins, so "chi" finds China before Chile
    .sort((a, b) => a[1] - b[1] || pop(a[0]) - pop(b[0]))
    .map(([c]) => c)
}

// The trip's destination: one or more countries, the first being the main one (its currency and time zone).
export default function CountryField({ label, value, onChange, hint }: { label: string; value: string[]; onChange: (codes: string[]) => void; hint?: string }) {
  const [open, setOpen] = useState(false)
  const picked = value.map((c) => countryOf(c)).filter((c): c is Country => Boolean(c))
  return (
    <div>
      <span className="label">{label}</span>
      <button type="button" className="input flex min-h-14 w-full items-center gap-3 text-left" onClick={() => setOpen(true)} aria-haspopup="dialog">
        {picked.length ? (
          <span className="min-w-0 flex-1 truncate">
            {picked.map((c, i) => (
              <span key={c.code}>
                {i > 0 && <span className="text-muted">, </span>}
                <span aria-hidden>{flag(c.code)}</span> {c.name}
              </span>
            ))}
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate text-muted">Somewhere else, or not sure yet</span>
        )}
        <Icon name="search" className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
      {open && (
        <CountrySheet
          title={label}
          value={value}
          onClose={() => setOpen(false)}
          onDone={(codes) => {
            remember(codes)
            onChange(codes)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function CountrySheet({ title, value, onDone, onClose }: { title: string; value: string[]; onDone: (codes: string[]) => void; onClose: () => void }) {
  const [codes, setCodes] = useState(value)
  const [q, setQ] = useState('')
  const results = useMemo(() => search(q), [q])
  const quick = useMemo(() => [...new Set([...recent(), ...POPULAR])].map((c) => countryOf(c)).filter((c): c is Country => Boolean(c)).slice(0, 10), [])

  const toggle = (code: string) => {
    setCodes((cs) => (cs.includes(code) ? cs.filter((c) => c !== code) : [...cs, code]))
    setQ('')
  }
  const makeMain = (code: string) => setCodes((cs) => [code, ...cs.filter((c) => c !== code)])

  const row = (c: Country) => {
    const on = codes.includes(c.code)
    return (
      <button
        key={c.code}
        type="button"
        role="option"
        aria-selected={on}
        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${on ? 'bg-surface2' : 'lg:hover:bg-surface2'}`}
        onClick={() => toggle(c.code)}
      >
        <span className="text-2xl leading-none" aria-hidden>
          {flag(c.code)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{c.name}</span>
          <span className="block text-xs text-muted">
            {c.currency} · {c.language}
          </span>
        </span>
        {on && <Icon name="check" className="h-5 w-5 text-accent" />}
      </button>
    )
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {codes.length > 0 && (
          <div>
            <div className="flex flex-wrap gap-2">
              {codes.map((code, i) => (
                <span key={code} className="chip" data-on={i === 0}>
                  <button type="button" onClick={() => makeMain(code)} aria-label={i === 0 ? `${countryOf(code)?.name}, the main country` : `Make ${countryOf(code)?.name} the main country`}>
                    {flag(code)} {countryOf(code)?.name}
                    {i === 0 && codes.length > 1 && <span className="ml-1 text-xs opacity-70">main</span>}
                  </button>
                  <button type="button" className="ml-1 opacity-70" onClick={() => toggle(code)} aria-label={`Remove ${countryOf(code)?.name}`}>
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            {codes.length > 1 && <p className="mt-2 text-xs text-muted">The main country sets the currency and time zone. Tap another to make it the main one.</p>}
          </div>
        )}

        <input
          className="input min-h-13"
          type="search"
          autoFocus
          placeholder="Search countries"
          aria-label="Search countries"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            // Enter picks the best match, so typing "chi" then Enter adds China
            if (e.key === 'Enter' && results[0]) {
              e.preventDefault()
              if (!codes.includes(results[0].code)) toggle(results[0].code)
              else setQ('')
            }
          }}
        />

        <div role="listbox" aria-multiselectable="true" aria-label="Countries" className="-mx-1 flex max-h-[45dvh] flex-col overflow-y-auto">
          {!q.trim() && (
            <>
              <div className="kicker px-3 pb-1">Popular</div>
              {quick.map(row)}
              <div className="kicker px-3 pt-4 pb-1">All countries</div>
            </>
          )}
          {results.map(row)}
          {q.trim() && results.length === 0 && <p className="px-3 py-4 text-sm text-muted">Tabi does not have facts for that country yet. Leave it blank and everything else still works.</p>}
        </div>

        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" className="btn" onClick={() => setCodes([])} disabled={!codes.length}>
            Clear
          </button>
          <button type="button" className="btn btn-primary min-h-12" onClick={() => onDone(codes)}>
            {codes.length ? `Done (${codes.length})` : 'Done'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
