import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { ai, AiError } from '../lib/ai'
import { copilotContext } from '../lib/copilotContext'
import { apply, describe, splitActions, type Action } from '../lib/copilotActions'
import { itemsOn } from '../lib/schedule'
import { category } from '../lib/constants'
import { fmtDay } from '../lib/dates'
import { toast } from '../lib/toast'
import WeatherChip from '../components/WeatherChip'
import Icon from '../components/Icon'

type Result = 'done' | 'undone' | 'failed'

interface Msg {
  role: 'user' | 'assistant'
  content: string
  actions?: Action[]
  results?: Result[]
}

const QUICK = ['What should we do right now?', 'Rain plan for today', 'Add a few good food spots nearby', 'Plan the rest of today', 'What is worth doing tomorrow?', 'Fill my empty days with ideas']

export default function Ask() {
  const { trip, ideas, stops, flights, tips, trains, today, days, cityOn, weatherOn } = useTrip()
  const { user } = useAuth()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null)
  const undo = useRef(new Map<string, () => void>())
  const end = useRef<HTMLDivElement>(null)
  const city = cityOn(today)
  const plan = itemsOn(ideas, today)

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [msgs, busy])

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => toast('Could not get your location', 'error'),
      { timeout: 8000 },
    )

  const send = async (q: string) => {
    if (!q.trim() || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: q.trim() }]
    setMsgs(next)
    setText('')
    setError('')
    setBusy(true)
    try {
      const context = copilotContext({ trip, ideas, stops, flights, today, city, weather: weatherOn(today), here, tips, trains })
      const answer = await ai({ kind: 'copilot', context, messages: next.map((m) => ({ role: m.role, content: m.content })) })
      const { text: shown, actions } = splitActions(answer, { days, city })
      // the changes happen straight away; each one can be undone
      const at = next.length
      const results: Result[] = actions.map((a, n) => {
        const done = apply(a, trip.id, user!, ideas)
        if (!done) return 'failed'
        undo.current.set(`${at}:${n}`, done.undo)
        return 'done'
      })
      setMsgs([...next, { role: 'assistant', content: shown || (actions.length ? 'Done.' : answer.trim()), actions, results }])
    } catch (e) {
      setError(e instanceof AiError ? e.message : 'Something went wrong.')
    }
    setBusy(false)
  }

  const take = (mi: number, ai: number) => {
    undo.current.get(`${mi}:${ai}`)?.()
    undo.current.delete(`${mi}:${ai}`)
    setMsgs((cur) => cur.map((m, i) => (i === mi ? { ...m, results: m.results?.map((r, j) => (j === ai ? 'undone' : r)) } : m)))
  }

  const chat = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto rounded-3xl border border-line bg-surface p-4">
        {msgs.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center gap-3 py-2 text-center">
            <span className="text-6xl">🦊</span>
            <h2 className="display text-3xl font-semibold">Ask Tabi</h2>
            <p className="max-w-sm text-muted">
              It knows your {ideas.length} saved ideas, your days, the time and the weather{city ? ` in ${city}` : ''}. Ask for ideas, or tell it to add things and plan days. Changes happen straight away, with an Undo.
            </p>
            <div className="mt-2 flex max-w-md flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button key={q} className="chip" onClick={() => send(q)}>
                  {q}
                </button>
              ))}
            </div>
            {!here && (
              <button className="mt-1 text-sm text-muted underline" onClick={locate}>
                Share my location for nearby suggestions
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="ml-12 self-end rounded-3xl rounded-br-lg bg-accent px-4 py-2.5 text-accent-fg">
                {m.content}
              </div>
            ) : (
              <div key={i} className="mr-8 self-start rounded-3xl rounded-bl-lg bg-surface2 p-4">
                <div className="whitespace-pre-wrap">{m.content}</div>
                {m.actions && m.actions.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
                    {m.actions.map((a, n) => {
                      const r = m.results?.[n]
                      return (
                        <div key={n} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 text-sm">
                          <span className={r === 'done' ? 'text-ok' : 'text-muted'}>{r === 'done' ? '✓' : r === 'undone' ? '↩' : '✕'}</span>
                          <span className={`min-w-0 flex-1 ${r === 'undone' ? 'text-muted line-through' : ''}`}>
                            {describe(a, ideas)}
                            {r === 'failed' && ' (could not find it)'}
                          </span>
                          {r === 'done' && undo.current.has(`${i}:${n}`) && (
                            <button className="btn btn-sm" onClick={() => take(i, n)}>
                              Undo
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ),
          )}
          {busy && <div className="mr-8 self-start rounded-3xl bg-surface2 px-4 py-3 text-muted">Thinking…</div>}
          {error && <p className="rounded-2xl border border-line bg-surface2 p-4 text-sm text-accent">{error}</p>}
          <div ref={end} />
        </div>
      </div>

      {msgs.length > 0 && (
        <div className="scroll-x mt-2">
          {QUICK.slice(0, 4).map((q) => (
            <button key={q} className="chip" disabled={busy} onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <input className="input bg-surface" placeholder="Ask, or say what to add or move…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-primary btn-icon h-12 w-12 shrink-0" disabled={busy || !text.trim()} aria-label="Send">
          <Icon name="arrow" />
        </button>
      </form>
    </div>
  )

  return (
    <div className="flex h-[calc(100dvh-18.5rem)] min-h-[26rem] gap-5 lg:h-[calc(100dvh-13rem)]">
      {chat}

      <aside className="hidden w-80 shrink-0 flex-col gap-4 overflow-y-auto lg:flex">
        <section className="card p-4">
          <div className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Today</div>
          <div className="display text-xl font-semibold">{fmtDay(today)}</div>
          <div className="mt-1 flex items-center gap-3 text-sm text-muted">
            {city && <span>{city}</span>}
            <WeatherChip w={weatherOn(today)} />
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            {plan.length === 0 && <p className="text-sm text-muted">Nothing planned today.</p>}
            {plan.map((i) => (
              <div key={i.id} className="flex items-center gap-2 text-sm">
                <span>{category(i.category).icon}</span>
                <span className={`min-w-0 flex-1 truncate ${i.done ? 'text-muted line-through' : ''}`}>{i.title}</span>
                {i.scheduledTime && <span className="text-muted">{i.scheduledTime}</span>}
              </div>
            ))}
          </div>
        </section>
        <section className="card p-4">
          <div className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Try saying</div>
          <ul className="mt-2 flex flex-col gap-2 text-sm text-muted">
            <li>“Add Sunshine City on Thursday afternoon”</li>
            <li>“Move teamLab to day 3 at 10am”</li>
            <li>“Plan a food crawl for tonight”</li>
            <li>“Find something indoors, it’s raining”</li>
          </ul>
        </section>
      </aside>
    </div>
  )
}
