import { weatherIcon, type Weather } from '../lib/weather'

export default function WeatherChip({ w, className = '' }: { w?: Weather; className?: string }) {
  if (!w) return null
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium ${className}`}
      title={w.typical ? 'Typical weather for these dates, from last year' : 'Forecast'}
    >
      <span>{weatherIcon(w.code)}</span>
      <span>
        {w.hi}° / {w.lo}°
      </span>
      {w.typical && <span className="opacity-60">typical</span>}
    </span>
  )
}
