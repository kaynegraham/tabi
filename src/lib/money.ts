import type { Expense, Member, SpendKind } from '../types'

export const KINDS: { value: SpendKind; label: string; icon: string }[] = [
  { value: 'food', label: 'Food', icon: '🍜' },
  { value: 'transport', label: 'Transport', icon: '🚆' },
  { value: 'stay', label: 'Stay', icon: '🛏️' },
  { value: 'shopping', label: 'Shopping', icon: '🛍️' },
  { value: 'fun', label: 'Fun', icon: '🎟️' },
  { value: 'other', label: 'Other', icon: '📌' },
]
export const kind = (k: SpendKind) => KINDS.find((x) => x.value === k) ?? KINDS[KINDS.length - 1]

// A trip's two currencies: where you are spending, and what you think in at home.
// An expense's rate is local units per one home unit at the time it was logged.
export interface Pair {
  local: string
  home: string
}

const formats = new Map<string, Intl.NumberFormat>()
export function fmt(n: number, currency: string) {
  let f = formats.get(currency)
  if (!f) {
    try {
      // 'en' spells out ambiguous dollars (A$, NZ$, US$) and keeps ¥, €, £ short
      f = new Intl.NumberFormat('en', { style: 'currency', currency })
    } catch {
      f = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
    }
    formats.set(currency, f)
  }
  return f.format(n)
}

export const symbol = (currency: string) => fmt(0, currency).replace(/[\d.,\s]/g, '') || currency

export const homeOf = (e: Expense, p: Pair) => (e.currency === p.home ? e.amount : e.amount / (e.rate || 1))
export const localOf = (e: Expense, p: Pair) => (e.currency === p.home ? e.amount * (e.rate || 1) : e.amount)

export const nameOf = (members: Member[], uid: string) => members.find((m) => m.id === uid)?.name ?? 'Someone'

// Net position per person in the home currency: positive means they are owed money.
export function balances(expenses: Expense[], uids: string[], p: Pair) {
  const net = new Map(uids.map((u) => [u, 0]))
  for (const e of expenses) {
    const total = homeOf(e, p)
    net.set(e.paidBy, (net.get(e.paidBy) ?? 0) + total)
    const split = e.split.length ? e.split : uids
    for (const u of split) net.set(u, (net.get(u) ?? 0) - total / split.length)
  }
  return net
}

export interface Payment {
  from: string
  to: string
  amount: number
}

// Fewest transfers that settle everyone: the biggest debtor pays the biggest creditor, repeat.
export function settle(net: Map<string, number>): Payment[] {
  const owe = [...net].filter(([, v]) => v < -0.005).map(([u, v]) => ({ u, v: -v })).sort((a, b) => b.v - a.v)
  const owed = [...net].filter(([, v]) => v > 0.005).map(([u, v]) => ({ u, v })).sort((a, b) => b.v - a.v)
  const out: Payment[] = []
  let i = 0
  let j = 0
  while (i < owe.length && j < owed.length) {
    const pay = Math.min(owe[i].v, owed[j].v)
    out.push({ from: owe[i].u, to: owed[j].u, amount: pay })
    owe[i].v -= pay
    owed[j].v -= pay
    if (owe[i].v < 0.005) i++
    if (owed[j].v < 0.005) j++
  }
  return out
}
