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

export const jpyOf = (e: Expense) => (e.currency === 'JPY' ? e.amount : e.amount * e.rate)
export const audOf = (e: Expense) => (e.currency === 'AUD' ? e.amount : e.amount / e.rate)

export const yen = (n: number) => `¥${Math.round(n).toLocaleString('en-AU')}`
export const aud = (n: number) => `A$${n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const nameOf = (members: Member[], uid: string) => members.find((m) => m.id === uid)?.name ?? 'Someone'

// Net position per person in AUD: positive means they are owed money.
export function balances(expenses: Expense[], uids: string[]) {
  const net = new Map(uids.map((u) => [u, 0]))
  for (const e of expenses) {
    const total = audOf(e)
    net.set(e.paidBy, (net.get(e.paidBy) ?? 0) + total)
    const split = e.split.length ? e.split : uids
    for (const u of split) net.set(u, (net.get(u) ?? 0) - total / split.length)
  }
  return net
}

export interface Payment {
  from: string
  to: string
  aud: number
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
    out.push({ from: owe[i].u, to: owed[j].u, aud: pay })
    owe[i].v -= pay
    owed[j].v -= pay
    if (owe[i].v < 0.005) i++
    if (owed[j].v < 0.005) j++
  }
  return out
}
