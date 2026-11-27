import { useMemo } from 'react'

const KEY = 'tabi:season'
export const seasonOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}
export const setSeason = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // storage unavailable
  }
}

// What is falling in Japan right now: cherry blossom in spring, red maple leaves in autumn, snow in winter.
export function currentSeason(d = new Date()) {
  const m = d.getMonth() + 1
  const day = d.getDate()
  const x = m * 100 + day
  if (x >= 315 && x <= 425) return { glyphs: ['🌸', '🌸', '✿'], name: 'sakura' }
  if (x >= 1010 && x <= 1205) return { glyphs: ['🍁', '🍂', '🍁'], name: 'koyo' }
  if (x >= 1215 || x <= 228) return { glyphs: ['❄️', '·', '❄'], name: 'snow' }
  return null
}

export default function Season() {
  const season = currentSeason()
  const bits = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: Math.round((i * 100) / 16 + Math.random() * 5),
        delay: -Math.random() * 18,
        dur: 12 + Math.random() * 10,
        size: 14 + Math.random() * 14,
        sway: 20 + Math.random() * 50,
      })),
    [],
  )
  if (!season || !seasonOn() || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="season-bit absolute top-0 opacity-70"
          style={{ left: `${b.left}%`, fontSize: b.size, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s`, ['--sway' as string]: `${b.sway}px` }}
        >
          {season.glyphs[i % season.glyphs.length]}
        </span>
      ))}
    </div>
  )
}
