import { useEffect, useState } from 'react'

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

const pad = (n: number) => String(n).padStart(2, '0')

// Live days / hours / minutes / seconds until a moment.
export default function Countdown({ target }: { target: number }) {
  const now = useNow()
  const ms = Math.max(0, target - now)
  const d = Math.floor(ms / 864e5)
  const h = Math.floor((ms % 864e5) / 36e5)
  const m = Math.floor((ms % 36e5) / 6e4)
  const s = Math.floor((ms % 6e4) / 1000)

  return (
    <div>
      <div className="flex items-baseline gap-3">
        <span className="display text-[6.5rem] leading-[0.9] font-semibold tabular-nums lg:text-[8rem]">{d}</span>
        <span className="text-2xl font-medium opacity-90">{d === 1 ? 'day' : 'days'}</span>
      </div>
      <div className="mt-4 grid max-w-xs grid-cols-3 gap-2">
        {[
          [h, 'hours'],
          [m, 'min'],
          [s, 'sec'],
        ].map(([v, label]) => (
          <div key={label as string} className="rounded-2xl bg-black/20 px-3 py-2 text-center backdrop-blur-sm">
            <div key={`${label}-${v}`} className="display animate-[pop_.25s_ease-out] text-3xl font-semibold tabular-nums">
              {pad(v as number)}
            </div>
            <div className="text-[10px] font-semibold tracking-[0.14em] uppercase opacity-75">{label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
