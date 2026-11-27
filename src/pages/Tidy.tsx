import { useState } from 'react'
import { useTrip } from '../trip'
import { clearPin, editIdea } from '../lib/db'
import { scanIdeas, type Fix } from '../lib/tidy'
import { toast } from '../lib/toast'

const KIND = { name: '✂️ Name', category: '🏷️ Category', pin: '📍 Pin' } as const

// Goes back over everything already saved and offers to fix what earlier versions got wrong. You see each change first.
export default function Tidy() {
  const { trip, ideas } = useTrip()
  const [fixes, setFixes] = useState<Fix[] | null>(null)
  const [off, setOff] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState('')
  const [applied, setApplied] = useState(0)

  const scan = async () => {
    setFixes(null)
    setApplied(0)
    setProgress(`0 of ${ideas.length}`)
    try {
      const found = await scanIdeas(ideas, (d, t) => setProgress(`${d} of ${t}`))
      setFixes(found)
      setOff(new Set())
    } catch {
      toast('Could not check. Are you online?', 'error')
    }
    setProgress('')
  }

  const apply = () => {
    const todo = (fixes ?? []).filter((f) => !off.has(f.id))
    for (const f of todo) {
      if (Object.keys(f.patch).length) editIdea(trip.id, f.ideaId, f.patch)
      if (f.clearPin) clearPin(trip.id, f.ideaId)
    }
    setApplied(todo.length)
    setFixes([])
    toast(`Fixed ${todo.length} ${todo.length === 1 ? 'thing' : 'things'}`)
  }

  const chosen = (fixes ?? []).filter((f) => !off.has(f.id)).length

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
      <div className="card flex flex-col gap-3 p-5">
        <h2 className="display text-xl font-semibold">Tidy up saved ideas</h2>
        <p className="text-sm text-muted">Checks every idea for names with an address stuck on, categories that do not fit (a cafe saved as a sight), and pins that landed nowhere near the city. You pick what to fix.</p>
        <button className="btn btn-primary self-start" disabled={Boolean(progress)} onClick={scan}>
          {progress ? `Checking… ${progress}` : fixes ? 'Check again' : `Check ${ideas.length} ideas`}
        </button>
      </div>

      {applied > 0 && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm">✅ Fixed {applied}. Days and the map update straight away.</p>}
      {fixes && fixes.length === 0 && applied === 0 && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm">✅ Nothing to fix. Everything looks right.</p>}

      {fixes && fixes.length > 0 && (
        <>
          <div className="flex flex-col gap-2">
            {fixes.map((f) => {
              const on = !off.has(f.id)
              return (
                <label key={f.id} className={`card flex cursor-pointer items-start gap-3 p-3 ${on ? '' : 'opacity-50'}`}>
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5 accent-[var(--accent)]"
                    checked={on}
                    onChange={() => setOff((cur) => {
                      const n = new Set(cur)
                      if (n.has(f.id)) n.delete(f.id)
                      else n.add(f.id)
                      return n
                    })}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold tracking-wider text-muted">{KIND[f.kind]}</span>
                    <span className="block font-semibold">{f.title}</span>
                    <span className="block text-sm text-muted">{f.detail}</span>
                  </span>
                </label>
              )
            })}
          </div>
          <button className="btn btn-primary min-h-12 sticky bottom-24 lg:bottom-4" disabled={chosen === 0} onClick={apply}>
            Fix {chosen} {chosen === 1 ? 'thing' : 'things'}
          </button>
        </>
      )}
    </div>
  )
}
