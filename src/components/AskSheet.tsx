import { useState, type FormEvent } from 'react'
import Sheet from './Sheet'

// A one-field sheet in place of the browser's prompt(), so a typo gets a message instead of being saved or ignored.
// read() turns the text into the value to save, or returns an error message. An empty box clears the value when
// clearable is set.
export default function AskSheet<T>({
  title,
  label,
  initial,
  hint,
  inputMode = 'text',
  placeholder,
  clearable,
  read,
  onSave,
  onClose,
}: {
  title: string
  label: string
  initial: string
  hint?: string
  inputMode?: 'text' | 'decimal' | 'numeric'
  placeholder?: string
  clearable?: string
  read: (text: string) => { value: T } | { error: string }
  onSave: (value: T | null) => void
  onClose: () => void
}) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) {
      if (!clearable) return setError('Type something first.')
      onSave(null)
      return onClose()
    }
    const r = read(text)
    if ('error' in r) return setError(r.error)
    onSave(r.value)
    onClose()
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <div>
          <label className="label" htmlFor="ask-field">
            {label}
          </label>
          <input
            id="ask-field"
            className="input min-h-14 text-xl"
            autoFocus
            inputMode={inputMode}
            placeholder={placeholder}
            value={text}
            aria-invalid={Boolean(error)}
            aria-describedby="ask-note"
            onChange={(e) => {
              setText(e.target.value)
              setError('')
            }}
          />
          <p id="ask-note" className={`mt-2 text-sm ${error ? 'text-accent' : 'text-muted'}`}>
            {error || hint}
          </p>
        </div>
        <button className="btn btn-primary min-h-12" type="submit">
          Save
        </button>
        {clearable && initial && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              onSave(null)
              onClose()
            }}
          >
            {clearable}
          </button>
        )}
      </form>
    </Sheet>
  )
}
