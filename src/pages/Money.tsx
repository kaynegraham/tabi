import { useState } from 'react'
import { useAuth } from '../auth'
import { useTrip } from '../trip'
import { addDays, fmtDay } from '../lib/dates'
import { newExpenseRef, removeExpense, saveExpense, setBudget } from '../lib/db'
import { useRate } from '../lib/fx'
import { KINDS, balances, kind, nameOf, settle, symbol } from '../lib/money'
import { CURRENCIES } from '../destinations/countries'
import { setTripCurrencies } from '../lib/db'
import DateField from '../components/DateField'
import AskSheet from '../components/AskSheet'
import { clean, LIMITS, MAX_AMOUNT, parseAmount } from '../lib/validate'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import Avatar from '../components/Avatar'
import { ai, aiPlace, parseJson } from '../lib/ai'
import { shrink } from '../lib/photo'
import { toast } from '../lib/toast'
import type { Expense, SpendKind } from '../types'

export default function Money() {
  const { trip, expenses, people: members, today, days, money: m } = useTrip()
  const fx = useRate(m.pair)
  const fmtHome = m.home
  const fmtLocal = m.local
  const homeOf = m.homeOf
  const localOf = m.localOf
  const same = m.pair.local === m.pair.home
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)

  const uids = trip.memberIds
  const net = balances(expenses, uids, m.pair)
  const payments = settle(net)
  const totalHome = expenses.reduce((n, e) => n + homeOf(e), 0)
  const totalLocal = expenses.reduce((n, e) => n + localOf(e), 0)
  const todayHome = expenses.filter((e) => e.date === today).reduce((n, e) => n + homeOf(e), 0)
  const spendDays = new Set(expenses.map((e) => e.date)).size
  const byKind = KINDS.map((k) => ({ ...k, fmtHome: expenses.filter((e) => e.kind === k.value).reduce((n, e) => n + homeOf(e), 0) })).filter((k) => k.fmtHome > 0).sort((a, b) => b.fmtHome - a.fmtHome)
  const dates = [...new Set(expenses.map((e) => e.date))].sort().reverse()
  const remaining = Math.max(0, days.filter((d) => d >= today).length - 1)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col gap-6">
        <div className="hero relative overflow-hidden p-6">
          <div className="text-sm font-semibold tracking-[0.14em] uppercase opacity-80">Spent so far</div>
          <div className="display mt-1 text-6xl leading-none font-semibold">{fmtHome(totalHome)}</div>
          {!same && <div className="mt-1 text-lg opacity-85">{fmtLocal(totalLocal)}</div>}
          <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
            <Stat label="Today" value={fmtHome(todayHome)} />
            <Stat label="Per day" value={spendDays ? fmtHome(totalHome / spendDays) : '–'} />
            <Stat label="Entries" value={String(expenses.length)} />
          </div>
        </div>

        <button className="btn btn-primary min-h-14 text-base" onClick={() => setEditing('new')}>
          <Icon name="plus" /> Add spend
        </button>

        {!same && !fx.known && (
          <p className="rounded-2xl border border-dashed border-line p-3 text-sm text-muted">
            No exchange rate for {m.pair.local} yet, so new spends count one for one in {m.pair.home}. Go online to fetch it, or set your own rate in the converter.
          </p>
        )}

        <Budget total={totalHome} budget={trip.budgetAud} left={Math.max(1, days.filter((d) => d >= today).length)} onSet={(v) => setBudget(trip.id, v)} />

        {expenses.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Log what you spend and Tabi works out who owes who.</p>
        ) : (
          dates.map((d) => (
            <section key={d}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 className="display text-lg font-semibold">{fmtDay(d)}</h2>
                <span className="text-sm text-muted">{fmtHome(expenses.filter((e) => e.date === d).reduce((n, e) => n + homeOf(e), 0))}</span>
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
                        <span className="block font-semibold">{e.currency === m.pair.home ? fmtHome(e.amount) : fmtLocal(e.amount)}</span>
                        {!same && <span className="block text-xs text-muted">{e.currency === m.pair.home ? fmtLocal(localOf(e)) : fmtHome(homeOf(e))}</span>}
                      </span>
                    </button>
                  ))}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="flex flex-col gap-6">
        <Currencies />
        {!same && <Converter fx={fx} />}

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
                    <div className="font-semibold">{fmtHome(p.amount)}</div>
                    {!same && <div className="text-xs text-muted">{fmtLocal(p.amount * fx.rate)}</div>}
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
                  <div className="font-semibold">{fmtHome(expenses.filter((e) => e.paidBy === u).reduce((n, e) => n + homeOf(e), 0))}</div>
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
                      {fmtHome(k.fmtHome)} · {Math.round((k.fmtHome / totalHome) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface3">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(k.fmtHome / totalHome) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            {remaining > 0 && spendDays > 0 && (
              <p className="mt-4 text-sm text-muted">
                At this pace the other {remaining} {remaining === 1 ? 'day' : 'days'} add about {fmtHome((totalHome / spendDays) * remaining)}.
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
  const { money: m } = useTrip()
  const fmtHome = m.home
  const [asking, setAsking] = useState(false)
  const ask = () => setAsking(true)
  const sheet = asking && (
    <AskSheet
      title="Trip budget"
      label={`Budget in ${m.pair.home}`}
      initial={budget ? String(budget) : ''}
      inputMode="decimal"
      placeholder="5000"
      hint="For the whole trip, for everyone together."
      clearable="Remove the budget"
      read={(t) => {
        const n = parseAmount(t)
        return n ? { value: n } : { error: 'That does not look like an amount. Try something like 5000.' }
      }}
      onSave={onSet}
      onClose={() => setAsking(false)}
    />
  )
  if (!budget) {
    return (
      <>
        <button className="btn btn-sm self-start" onClick={ask}>
          Set a trip budget
        </button>
        {sheet}
      </>
    )
  }
  const pct = Math.min(100, (total / budget) * 100)
  const over = total > budget
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="font-semibold">Budget</span>
        <button className="text-sm text-muted underline" onClick={ask}>
          {fmtHome(budget)}
        </button>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface3">
        <div className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted">
        {over ? `${fmtHome(total - budget)} over budget` : `${fmtHome(budget - total)} left, about ${fmtHome((budget - total) / left)} a day for ${left} ${left === 1 ? 'day' : 'days'}`}
      </p>
      {sheet}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-fg/[0.07] px-3 py-2">
      <div className="text-xs opacity-75">{label}</div>
      <div className="text-[13px] font-semibold whitespace-nowrap sm:text-sm">{value}</div>
    </div>
  )
}

function Currencies() {
  const { trip, money: m } = useTrip()
  const [open, setOpen] = useState(false)
  const [local, setLocal] = useState(m.pair.local)
  const [home, setHome] = useState(m.pair.home)
  if (!open) {
    return (
      <button className="btn btn-sm self-start" onClick={() => setOpen(true)}>
        {m.pair.local === m.pair.home ? `Money in ${m.pair.home}` : `Spending in ${m.pair.local}, home in ${m.pair.home}`} · Change
      </button>
    )
  }
  const pick = (value: string, set: (v: string) => void, id: string, label: string) => (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} className="input" value={value} onChange={(e) => set(e.target.value)}>
        {CURRENCIES.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </div>
  )
  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="display text-xl font-semibold">Currencies</h2>
      <div className="grid grid-cols-2 gap-3">
        {pick(local, setLocal, 'cur-local', 'Spending in')}
        {pick(home, setHome, 'cur-home', 'Home currency')}
      </div>
      <p className="text-xs text-muted">Totals, budget and who owes who are shown in the home currency. Spends already logged keep the rate they were logged at.</p>
      <div className="flex gap-2">
        <button
          className="btn btn-primary btn-sm"
          onClick={() => {
            setTripCurrencies(trip.id, local, home)
            setOpen(false)
          }}
        >
          Save
        </button>
        <button className="btn btn-sm" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </section>
  )
}

function Converter({ fx }: { fx: ReturnType<typeof useRate> }) {
  const { money: m } = useTrip()
  const [text, setText] = useState('')
  const [fromLocal, setFromLocal] = useState(true)
  const [setting, setSetting] = useState(false)
  const n = parseAmount(text) ?? 0
  const out = fromLocal ? n / fx.rate : n * fx.rate
  const L = symbol(m.pair.local)
  const H = symbol(m.pair.home)
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="display text-xl font-semibold">Converter</h2>
        <button className="btn btn-sm" onClick={() => setFromLocal(!fromLocal)}>
          {fromLocal ? `${L} → ${H}` : `${H} → ${L}`}
        </button>
      </div>
      <input className="input text-2xl" inputMode="decimal" aria-label={`Amount in ${fromLocal ? m.pair.local : m.pair.home}`} placeholder={fromLocal ? `${L} 1,200` : `${H} 10`} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="display mt-3 text-4xl font-semibold">{n > 0 ? (fromLocal ? m.home(out) : m.local(out)) : '–'}</div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span className="min-w-0 flex-1">
          {fx.known ? `${m.local(fx.rate)} per ${m.home(1)}` : `No live rate for ${m.pair.local}. Set your own.`}{' '}
          {fx.known && (fx.manual !== null ? '(your rate)' : fx.live ? `· updated ${fx.at ? new Date(fx.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}` : '(estimate, connect to refresh)')}
        </span>
        <button
          className="btn btn-sm"
          onClick={() => setSetting(true)}
        >
          Set rate
        </button>
      </div>
      {text.trim() && !n && <p className="mt-2 text-sm text-accent">Type an amount, like 1200 or 12,50.</p>}
      {setting && (
        <AskSheet
          title="Your exchange rate"
          label={`${m.pair.local} for 1 ${m.pair.home}`}
          initial={fx.manual !== null ? String(fx.rate) : ''}
          inputMode="decimal"
          placeholder={String(Math.round(fx.rate * 100) / 100)}
          hint="Use the rate your card or the exchange booth gives you."
          clearable="Use the live rate"
          read={(t) => {
            const x = parseAmount(t)
            return x ? { value: x } : { error: 'That does not look like a rate. Try something like 97.5.' }
          }}
          onSave={fx.setRate}
          onClose={() => setSetting(false)}
        />
      )}
    </section>
  )
}

export function SpendSheet({ existing, rate, onClose }: { existing: Expense | null; rate: number; onClose: () => void }) {
  const { user } = useAuth()
  const { trip, people: members, today, money: m, pack } = useTrip()
  const uids = trip.memberIds
  const fmtHome = m.home
  const fmtLocal = m.local
  const [title, setTitle] = useState(existing?.title ?? '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [currency, setCurrency] = useState<string>(existing?.currency ?? m.pair.local)
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? user!.uid)
  const [split, setSplit] = useState<string[]>(existing?.split.length ? existing.split : uids)
  const [date, setDate] = useState(existing?.date ?? today)
  const [k, setKind] = useState<SpendKind>(existing?.kind ?? 'food')
  const [scanning, setScanning] = useState(false)

  const scan = async (f?: File) => {
    if (!f) return
    setScanning(true)
    try {
      const r = parseJson<{ merchant?: string; total?: number; currency?: string; date?: string; kind?: SpendKind }>(await ai({ kind: 'receipt', image: await shrink(f, 1400, 0.8), place: aiPlace(trip, pack) }))
      if (!r?.total) throw new Error('none')
      setAmount(String(r.total))
      if (r.currency === m.pair.local || r.currency === m.pair.home) setCurrency(r.currency)
      if (r.merchant) setTitle(r.merchant)
      if (r.kind && KINDS.some((x) => x.value === r.kind)) setKind(r.kind)
      if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) setDate(r.date)
      toast('Receipt read. Check the numbers.')
    } catch {
      toast('Could not read that receipt', 'error')
    }
    setScanning(false)
  }

  const value = parseAmount(amount) ?? 0
  const problem = !amount.trim() ? '' : !value ? `Type an amount, like 1200 or 12,50 (under ${MAX_AMOUNT.toLocaleString()}).` : split.length === 0 ? 'Pick at least one person to split it with.' : ''
  const ok = value > 0 && split.length > 0

  const save = () => {
    const ref = existing ? existing.id : newExpenseRef(trip.id).id
    saveExpense(trip.id, ref, {
      title: clean(title, LIMITS.title) || kind(k).label,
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
          <input className="input text-2xl" autoFocus inputMode="decimal" placeholder="0" aria-label="Amount" aria-invalid={Boolean(problem)} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="flex rounded-2xl border border-line bg-surface2 p-1">
            {[...new Set([m.pair.local, m.pair.home])].map((c) => (
              <button key={c} className={`rounded-xl px-4 font-semibold transition ${currency === c ? 'bg-accent text-accent-fg' : 'text-muted'}`} onClick={() => setCurrency(c)} aria-pressed={currency === c}>
                {symbol(c)}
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
        {value > 0 && m.pair.local !== m.pair.home && <p className="-mt-2 text-sm text-muted">{currency === m.pair.home ? fmtLocal(value * (existing?.rate ?? rate)) : fmtHome(value / (existing?.rate ?? rate))}</p>}

        <input className="input" maxLength={LIMITS.title} placeholder="What for? (dinner, train tickets…)" value={title} onChange={(e) => setTitle(e.target.value)} />

        <div className="scroll-x">
          {KINDS.map((x) => (
            <button key={x.value} className="chip" data-on={k === x.value} onClick={() => setKind(x.value)}>
              {x.icon} {x.label}
            </button>
          ))}
        </div>

        <DateField label="Date" value={date} min={addDays(trip.startDate, -365)} max={addDays(trip.endDate, 60)} onChange={setDate} />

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
                if (!confirm(`Delete "${existing.title}"?`)) return
                removeExpense(trip.id, existing.id)
                onClose()
              }}
            >
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )}
          {problem && <p className="col-span-2 text-sm text-accent">{problem}</p>}
          <button className="btn btn-primary min-h-12 col-start-2" disabled={!ok} onClick={save}>
            Save
          </button>
        </div>
      </div>
    </Sheet>
  )
}
