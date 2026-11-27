import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'

const stack: object[] = []

export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const self = useRef({})
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const me = self.current
    stack.push(me)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stack[stack.length - 1] === me && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(me), 1)
    }
  }, [onClose])

  // Keyboard and screen reader users land inside the sheet, and go back to where they were when it closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus()
    return () => before?.focus?.()
  }, [])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex animate-[fade-in_.15s_ease-out] items-end justify-center bg-black/60 backdrop-blur-sm lg:items-center lg:p-6"
      onClick={onClose}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="max-h-[92dvh] w-full max-w-lg animate-[sheet-up_.22s_ease-out] overflow-y-auto rounded-t-[2rem] border border-line bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl outline-none lg:max-w-xl lg:rounded-[2rem] lg:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-surface3 lg:hidden" />
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="display min-w-0 truncate text-2xl font-semibold">
            {title}
          </h2>
          <button className="btn btn-icon btn-sm shrink-0" onClick={onClose} aria-label="Close">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
