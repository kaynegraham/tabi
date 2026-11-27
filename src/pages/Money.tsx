import { useState } from 'react'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { fmtDay } from '../lib/dates'
import { newExpenseRef, removeExpense, saveExpense, setBudget } from '../lib/db'
import { useRate } from '../lib/fx'
import { KINDS, aud, audOf, balances, jpyOf, kind, nameOf, settle, yen } from '../lib/money'
import DateField from '../components/DateField'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import Avatar from '../components/Avatar'
import { ai, parseJson } from '../lib/ai'
import { shrink } from '../lib/photo'
import { toast } from '../lib/toast'
import type { Currency, Expense, SpendKind } from '../types'

export default function Money() {
  const { trip, expenses, people: members, today, days } = useTrip()
  const fx = useRate()
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)

  const uids = trip.memberIds
  const net = balances(expenses, uids)
  const payments = settle(net)
  const totalAud = expenses.reduce((n, e) => n + audOf(e), 0)
  const totalJpy = expenses.reduce((n, e) => n + jpyOf(e), 0)
  const todayAud = expenses.filter((e) => e.date === today).reduce((n, e) => n + audOf(e), 0)
  const spendDays = new Set(expenses.map((e) => e.date)).size
  const byKind = KINDS.map((k) => ({ ...k, aud: expenses.filter((e) => e.kind === k.value).reduce((n, e) => n + audOf(e), 0) })).filter((k) => k.aud > 0).sort((a, b) => b.aud - a.aud)
  const dates = [...new Set(expenses.map((e) => e.date))].sort().reverse()
  const remaining = Math.max(0, days.filter((d) => d >= today).length - 1)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col gap-6">
        <div className="relative overflow-hidden rounded-[2rem] p-6 text-white" style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}>
          <div className="text-sm font-semibold tracking-[0.14em] uppercase opacity-80">Spent so far</div>
          <div className="display mt-1 text-6xl leading-none font-semibold">{aud(totalAud)}</div>
          <div className="mt-1 text-lg opacity-85">{yen(totalJpy)}</div>
          <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
            <Stat label="Today" value={aud(todayAud)} />
            <Stat label="Per day" value={spendDays ? aud(totalAud / spendDays) : '–'} />
            <Stat label="Entries" value={String(expenses.length)} />
          </div>
        </div>

        <button className="btn btn-primary min-h-14 text-base" onClick={() => setEditing('new')}>
          <Icon name="plus" /> Add spend
        </button>

        <Budget total={totalAud} budget={trip.budgetAud} left={Math.max(1, days.filter((d) => d >= today).length)} onSet={(v) => setBudget(trip.id, v)} />

        {expenses.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Log what you spend and Tabi works out who owes who.</p>
        ) : (
          dates.map((d) => (
            <section key={d}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h3 className="display text-lg font-semibold">{fmtDay(d)}</h3>
                <span className="text-sm text-muted">{aud(expenses.filter((e) => e.date === d).reduce((n, e) => n + audOf(e), 0))}</span>
              </div>
              <div className="flex flex-col gap-2">
                {expenses
                  .filter((e) => e.date === d)
                  .sort((a, b) => b.createdAt - a.createdAt)
                  .map((e) => (
                    <button key={e.id} className="card flex items-center gap-3 p-3 text-left transition active:scale-[0.99]" onClick={() => setEditing(e)}>
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface2 text-xl">{kind(e.kind).icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{e.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {nameOf(members, e.paidBy)} paid · {e.split.length === uids.length || e.split.length === 0 ? 'split evenly' : `split ${e.split.length} ways`}
                        </span>
                      </span>
                      <span className="text-right whitespace-nowrap">
                        <span className="block font-semibold">{e.currency === 'JPY' ? yen(e.amount) : aud(e.amount)}</span>
                        <span className="block text-xs text-muted">{e.currency === 'JPY' ? aud(audOf(e)) : yen(jpyOf(e))}</span>
                      </span>
                    </button>
                  ))}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="flex flex-col gap-6">
        <Converter fx={fx} />

        <section className="card p-5">
          <h2 className="display mb-3 text-xl font-semibold">Who owes who</h2>
          {payments.length === 0 ? (
            <p className="text-sm text-muted">{expenses.length ? 'All square.' : 'Nothing to settle yet.'}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {payments.map((p) => (
                <div key={p.from + p.to} className="flex items-center gap-3 rounded-2xl bg-surface2 p-3">
                  <Avatar name={nameOf(members, p.from)} size={34} />
                  <div className="min-w-0 flex-1 text-sm">
                    <b>{nameOf(members, p.from)}</b> pays <b>{nameOf(members, p.to)}</b>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold">{aud(p.aud)}</div>
                    <div className="text-xs text-muted">{yen(p.aud * fx.rate)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {uids.length > 1 && (
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              {uids.map((u) => (
                <div key={u} className="rounded-2xl border border-line p-3">
                  <div className="truncate text-muted">{nameOf(members, u)} paid</div>
                  <div className="font-semibold">{aud(expenses.filter((e) => e.paidBy === u).reduce((n, e) => n + audOf(e), 0))}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {byKind.length > 0 && (
          <section className="card p-5">
            <h2 className="display mb-3 text-xl font-semibold">Where it went</h2>
            <div className="flex flex-col gap-3">
              {byKind.map((k) => (
                <div key={k.value}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {k.icon} {k.label}
                    </span>
                    <span className="text-muted">
                      {aud(k.aud)} · {Math.round((k.aud / totalAud) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface3">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(k.aud / totalAud) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            {remaining > 0 && spendDays > 0 && (
              <p className="mt-4 text-sm text-muted">
                At this pace the other {remaining} {remaining === 1 ? 'day' : 'days'} add about {aud((totalAud / spendDays) * remaining)}.
              </p>
            )}
          </section>
        )}
      </div>

      {editing && <SpendSheet existing={editing === 'new' ? null : editing} rate={fx.rate} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Budget({ total, budget, left, onSet }: { total: number; budget?: number; left: number; onSet: (v: number | null) => void }) {
  const ask = () => {
    const v = prompt('Trip budget in A$ (leave empty to remove)', budget ? String(budget) : '')
    if (v === null) return
    const n = Number(v.replace(/[$,]/g, ''))
    onSet(n > 0 ? n : null)
  }
  if (!budget) {
    return (
      <button className="btn btn-sm self-start" onClick={ask}>
        Set a trip budget
      </button>
    )
  }
  const pct = Math.min(100, (total / budget) * 100)
  const over = total > budget
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-semibold">Budget</span>
        <button className="text-sm text-muted underline" onClick={ask}>
          {aud(budget)}
        </button>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface3">
        <div className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">
        {over ? `${aud(total - budget)} over budget` : `${aud(budget - total)} left, about ${aud((budget - total) / left)} a day for ${left} ${left === 1 ? 'day' : 'days'}`}
      </p>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-black/20 px-3 py-2">
      <div className="text-xs opacity-75">{label}</div>
      <div className="text-[13px] font-semibold whitespace-nowrap sm:text-sm">{value}</div>
    </div>
  )
}

function Converter({ fx }: { fx: ReturnType<typeof useRate> }) {
  const [text, setText] = useState('')
  const [from, setFrom] = useState<Currency>('JPY')
  const n = Number(text.replace(/,/g, ''))
  const out = from === 'JPY' ? n / fx.rate : n * fx.rate
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="display text-xl font-semibold">Converter</h2>
        <button className="btn btn-sm" onClick={() => setFrom(from === 'JPY' ? 'AUD' : 'JPY')}>
          {from === 'JPY' ? '¥ → A$' : 'A$ → ¥'}
        </button>
      </div>
      <input className="input text-2xl" inputMode="decimal" placeholder={from === 'JPY' ? '¥ 1,200' : 'A$ 10'} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="display mt-3 text-4xl font-semibold">{n > 0 ? (from === 'JPY' ? aud(out) : yen(out)) : '–'}</div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span className="min-w-0 flex-1">
          ¥{fx.rate.toFixed(2)} per A$1 {fx.manual !== null ? '(your rate)' : fx.live ? `· updated ${fx.at ? new Date(fx.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}` : '(estimate, connect to refresh)'}
        </span>
        <button
          className="btn btn-sm"
          onClick={() => {
            const v = prompt('Your rate: yen per A$1 (leave empty to use the live rate)', String(fx.rate))
            if (v === null) return
            const x = Number(v)
            fx.setRate(x > 0 ? x : null)
          }}
        >
          Set rate
        </button>
      </div>
    </section>
  )
}

export function SpendSheet({ existing, rate, onClose }: { existing: Expense | null; rate: number; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, people: members, today } = useTrip()
  const uids = trip.memberIds
  const [title, setTitle] = useState(existing?.title ?? '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [currency, setCurrency] = useState<Currency>(existing?.currency ?? 'JPY')
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? user!.uid)
  const [split, setSplit] = useState<string[]>(existing?.split.length ? existing.split : uids)
  const [date, setDate] = useState(existing?.date ?? today)
  const [k, setKind] = useState<SpendKind>(existing?.kind ?? 'food')
  const [scanning, setScanning] = useState(false)

  const scan = async (f?: File) => {
    if (!f) return
    setScanning(true)
    try {
      const r = parseJson<{ merchant?: string; total?: number; currency?: string; date?: string; kind?: SpendKind }>(await ai({ kind: 'receipt', image: await shrink(f, 1400, 0.8) }))
      if (!r?.total) throw new Error('none')
      setAmount(String(r.total))
      if (r.currency === 'JPY' || r.currency === 'AUD') setCurrency(r.currency)
      if (r.merchant) setTitle(r.merchant)
      if (r.kind && KINDS.some((x) => x.value === r.kind)) setKind(r.kind)
      if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) setDate(r.date)
      toast('Receipt read. Check the numbers.')
    } catch {
      toast('Could not read that receipt', 'error')
    }
    setScanning(false)
  }

  const value = Number(amount.replace(/,/g, ''))
  const ok = value > 0 && split.length > 0

  const save = () => {
    const ref = existing ? existing.id : newExpenseRef(trip.id).id
    saveExpense(trip.id, ref, {
      title: title.trim() || kind(k).label,
      amount: value,
      currency,
      rate: existing?.rate ?? rate,
      paidBy,
      split,
      date,
      kind: k,
      createdAt: existing?.createdAt ?? Date.now(),
    })
    onClose()
  }

  return (
    <Sheet title={existing ? 'Edit spend' : 'Add spend'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input className="input text-2xl" autoFocus inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="flex rounded-2xl border border-line bg-surface2 p-1">
            {(['JPY', 'AUD'] as const).map((c) => (
              <button key={c} className={`rounded-xl px-4 font-semibold transition ${currency === c ? 'bg-accent text-accent-fg' : 'text-muted'}`} onClick={() => setCurrency(c)}>
                {c === 'JPY' ? '¥' : 'A$'}
              </button>
            ))}
          </div>
        </div>
        {!existing && (
          <label className="btn btn-sm self-start">
            <Icon name="camera" className="h-4 w-4" /> {scanning ? 'Reading…' : 'Scan a receipt'}
            <input type="file" accept="image/*" capture="environment" className="hidden" disabled={scanning} onChange={(e) => (scan(e.target.files?.[0]), (e.target.value = ''))} />
          </label>
        )}
        {value > 0 && <p className="-mt-2 text-sm text-muted">{currency === 'JPY' ? aud(value / (existing?.rate ?? rate)) : yen(value * (existing?.rate ?? rate))}</p>}

        <input className="input" placeholder="What for? (ramen, Suica top-up…)" value={title} onChange={(e) => setTitle(e.target.value)} />

        <div className="scroll-x">
          {KINDS.map((x) => (
            <button key={x.value} className="chip" data-on={k === x.value} onClick={() => setKind(x.value)}>
              {x.icon} {x.label}
            </button>
          ))}
        </div>

        <DateField label="Date" value={date} onChange={setDate} />

        {uids.length > 1 && (
          <>
            <div>
              <span className="label">Paid by</span>
              <div className="flex flex-wrap gap-2">
                {uids.map((u) => (
                  <button key={u} className="chip" data-on={paidBy === u} onClick={() => setPaidBy(u)}>
                    {nameOf(members, u)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Split between</span>
              <div className="flex flex-wrap gap-2">
                {uids.map((u) => (
                  <button key={u} className="chip" data-on={split.includes(u)} onClick={() => setSplit(split.includes(u) ? split.filter((x) => x !== u) : [...split, u])}>
                    {nameOf(members, u)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-[auto_1fr] gap-2">
          {existing && (
            <button
              className="btn btn-icon"
              aria-label="Delete"
              onClick={() => {
                removeExpense(trip.id, existing.id)
                onClose()
              }}
            >
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )}
          <button className="btn btn-primary min-h-12 col-start-2" disabled={!ok} onClick={save}>
            Save
          </button>
        </div>
      </div>
    </Sheet>
  )
}
