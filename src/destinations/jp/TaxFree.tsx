import { useState } from 'react'
import { useTrip } from '../../trip'
import { fmt } from '../../lib/money'
import { TAX_FREE_MIN, preTax, taxFreeRefund } from './japan'

const yen = (n: number) => fmt(n, 'JPY')

export default function TaxFree() {
  const { expenses: all } = useTrip()
  const expenses = all.filter((e) => e.kind === 'shopping' && e.currency === 'JPY')
  const [text, setText] = useState('')
  const n = Number(text.replace(/,/g, ''))
  const eligible = expenses.filter((e) => preTax(e.amount) >= TAX_FREE_MIN)
  const refund = eligible.reduce((s, e) => s + taxFreeRefund(e.amount), 0)
  return (
    <section className="card p-4">
      <h3 className="mb-1 font-semibold">🛍️ Tax-free shopping</h3>
      <p className="mb-3 text-xs text-muted">Spend ¥5,000 or more before tax in one shop, show your passport, and keep the goods sealed until you leave Japan. You skip the 10 percent tax.</p>
      <input className="input" inputMode="numeric" placeholder="Price on the tag, with tax (¥)" value={text} onChange={(e) => setText(e.target.value)} />
      {n > 0 && (
        <p className="mt-2 text-sm">
          {preTax(n) >= TAX_FREE_MIN ? (
            <>
              <span className="font-semibold text-accent">Tax-free eligible.</span> You pay about {yen(preTax(n))} and save {yen(taxFreeRefund(n))}.
            </>
          ) : (
            <>Not eligible yet. Add about {yen(Math.ceil(TAX_FREE_MIN * 1.1 - n))} more in the same shop.</>
          )}
        </p>
      )}
      {expenses.length > 0 && (
        <div className="mt-4 border-t border-line pt-3 text-sm">
          <div className="font-medium">From your logged shopping</div>
          {eligible.length === 0 ? <p className="text-muted">None of your shopping spends reach ¥5,000 in one shop yet.</p> : (
            <>
              <ul className="mt-1 space-y-0.5 text-muted">
                {eligible.map((e) => (
                  <li key={e.id}>
                    {e.title} · {yen(e.amount)} · saves {yen(taxFreeRefund(e.amount))}
                  </li>
                ))}
              </ul>
              <p className="mt-2 font-semibold">Possible tax saved: {yen(refund)}</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
