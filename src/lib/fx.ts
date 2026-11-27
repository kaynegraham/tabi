import { useEffect, useState } from 'react'
import { cached, remember } from './geo'

const KEY = 'tabi:fx'
const FALLBACK = 100

interface Saved {
  rate: number
  at: number
}

// Yen per Australian dollar. Refreshed at most every few hours; the last good value is kept for offline use.
export function useRate() {
  const [saved, setSaved] = useState<Saved | null>(() => cached<Saved>(KEY))
  const [manual, setManual] = useState<number | null>(() => cached<number>(`${KEY}:manual`))

  useEffect(() => {
    if (!navigator.onLine || (saved && Date.now() - saved.at < 6 * 36e5)) return
    fetch('https://api.frankfurter.dev/v1/latest?base=AUD&symbols=JPY')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { rates?: { JPY?: number } }) => {
        const rate = d.rates?.JPY
        if (!rate) return
        const next = { rate, at: Date.now() }
        remember(KEY, next)
        setSaved(next)
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setRate = (v: number | null) => {
    remember(`${KEY}:manual`, v)
    setManual(v)
  }

  return { rate: manual ?? saved?.rate ?? FALLBACK, live: manual === null && Boolean(saved), at: saved?.at ?? null, manual, setRate }
}
