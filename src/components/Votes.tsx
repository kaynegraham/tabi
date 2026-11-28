import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { voteIdea } from '../lib/db'
import type { Idea } from '../types'

export const bothKeen = (idea: Idea, members: number) =>
  members >= 2 && Object.values(idea.votes ?? {}).filter((v) => v === 1).length >= members

export default function Votes({ idea }: { idea: Idea }) {
  const { user } = useAuth()
  const { trip } = useTrip()
  const votes = Object.values(idea.votes ?? {})
  const ups = votes.filter((v) => v === 1).length
  const downs = votes.filter((v) => v === -1).length
  const mine = idea.votes?.[user!.uid]

  const cast = (v: 1 | -1) => voteIdea(trip.id, idea.id, user!.uid, mine === v ? null : v)

  const btn = (v: 1 | -1, n: number, icon: string) => (
    <button
      className={`guest-inert inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm font-medium transition active:scale-90 ${
        mine === v ? 'border-accent/60 bg-accent/15 text-fg' : 'border-line bg-surface2 text-muted'
      }`}
      onClick={() => cast(v)}
      aria-label={`${v === 1 ? 'Keen' : 'Not keen'}${n > 0 ? `, ${n}` : ''}`}
      aria-pressed={mine === v}
    >
      {icon}
      {n > 0 && <span>{n}</span>}
    </button>
  )

  return (
    <span className="flex items-center gap-1.5">
      {btn(1, ups, '👍')}
      {btn(-1, downs, '👎')}
    </span>
  )
}
