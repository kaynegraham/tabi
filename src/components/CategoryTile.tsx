import { category } from '../lib/constants'
import type { Category } from '../types'

export default function CategoryTile({ value, size = 44 }: { value: Category; size?: number }) {
  const c = category(value)
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl border border-line bg-surface"
      style={{ width: size, height: size, fontSize: size * 0.44 }}
    >
      {c.icon}
    </span>
  )
}
