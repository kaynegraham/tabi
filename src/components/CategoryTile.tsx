import { category } from '../lib/constants'
import type { Category } from '../types'

export default function CategoryTile({ value, size = 44 }: { value: Category; size?: number }) {
  const c = category(value)
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-2xl"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.5,
        background: `hsl(${c.hue} 70% 55% / 0.16)`,
        boxShadow: `inset 0 0 0 1px hsl(${c.hue} 70% 55% / 0.25)`,
      }}
    >
      {c.icon}
    </span>
  )
}
