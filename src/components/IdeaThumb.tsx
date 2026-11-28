import { useState } from 'react'
import CategoryTile from './CategoryTile'
import type { Idea } from '../types'

export default function IdeaThumb({ idea, size = 38 }: { idea: Pick<Idea, 'imageUrl' | 'category'>; size?: number }) {
  const [bad, setBad] = useState(false)
  if (idea.imageUrl && !bad) {
    return (
      <img
        src={idea.imageUrl}
        alt=""
        loading="lazy"
        onError={() => setBad(true)}
        className="shrink-0 rounded-2xl object-cover"
        style={{ width: size, height: size }}
      />
    )
  }
  return <CategoryTile value={idea.category} size={size} />
}
