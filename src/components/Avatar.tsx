import { colourFor } from '../lib/palette'

export default function Avatar({ name, size = 24 }: { name: string; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.42, background: colourFor(name) }}
    >
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}
