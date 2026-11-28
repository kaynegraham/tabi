import { useEffect, useState } from 'react'
import { cached, remember } from './geo'
import type { Pair } from './money'

interface Saved {
  rate: number
  at: number
}

// Local units per one home unit. Refreshed at most every few hours; the last good value is kept for offline use.
// Frankfurter covers the main currencies; for the rest the traveller sets the rate themselves.
export function useRate(p: Pair) {
  const key = `tabi:fx:${p.home}-${p.local}`
  const same = p.home === p.local
  const [saved, setSaved] = useState<Saved | null>(() => cached<Saved>(key) ?? (p.home === 'AUD' && p.local === 'JPY' ? cached<Saved>('tabi:fx') : null))
  const [manual, setManual] = useState<number | null>(() => cached<number>(`${key}:manual`))

  useEffect(() => {
    setSaved(cached<Saved>(key))
    setManual(cached<number>(`${key}:manual`))
    if (same || !navigator.onLine) return
    const old = cached<Saved>(key)
    if (old && Date.now() - old.at < 6 * 36e5) return
    fetch(`https://api.frankfurter.dev/v1/latest?base=${p.home}&symbols=${p.local}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { rates?: Record<string, number> }) => {
        const rate = d.rates?.[p.local]
        if (!rate) return
        const next = { rate, at: Date.now() }
        remember(key, next)
        setSaved(next)
      })
      .catch(() => {})
  }, [key, same, p.home, p.local])

  const setRate = (v: number | null) => {
    remember(`${key}:manual`, v)
    setManual(v)
  }

  return { rate: same ? 1 : (manual ?? saved?.rate ?? 1), known: same || manual !== null || Boolean(saved), live: manual === null && Boolean(saved), at: saved?.at ?? null, manual, setRate, same }
}
