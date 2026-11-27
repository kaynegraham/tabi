import { useEffect, useState } from 'react'
import Icon from './Icon'
import type { ToastKind } from '../lib/toast'

interface Item {
  id: number
  message: string
  kind: ToastKind
}

export default function Toaster() {
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    let n = 0
    const on = (e: Event) => {
      const { message, kind } = (e as CustomEvent<{ message: string; kind: ToastKind }>).detail
      const id = ++n
      setItems((l) => [...l.slice(-2), { id, message, kind }])
      setTimeout(() => setItems((l) => l.filter((i) => i.id !== id)), 3200)
    }
    window.addEventListener('tabi:toast', on)
    return () => window.removeEventListener('tabi:toast', on)
  }, [])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-8">
      {items.map((i) => (
        <div
          key={i.id}
          className="glass pointer-events-auto flex animate-[sheet-up_.2s_ease-out] items-center gap-2 rounded-full border border-line px-4 py-2.5 text-sm font-medium shadow-lg"
        >
          <Icon name={i.kind === 'ok' ? 'check' : 'close'} className={`h-4 w-4 ${i.kind === 'ok' ? 'text-ok' : 'text-accent'}`} />
          {i.message}
        </div>
      ))}
    </div>
  )
}
