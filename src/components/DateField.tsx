import { useState } from 'react'
import DatePicker from './DatePicker'
import Icon from './Icon'
import { fmtLong } from '../lib/dates'

export default function DateField({
  label,
  value,
  onChange,
  min,
  max,
  start,
  placeholder = 'Select date',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  min?: string
  max?: string
  start?: string
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="min-w-0">
      <span className="label">{label}</span>
      <button
        type="button"
        className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-surface2 px-4 text-left transition active:scale-[0.99]"
        onClick={() => setOpen(true)}
      >
        <Icon name="calendar" className="h-5 w-5 shrink-0 text-muted" />
        <span className={`min-w-0 flex-1 truncate text-base ${value ? 'font-medium' : 'text-muted'}`}>{value ? fmtLong(value) : placeholder}</span>
      </button>
      {open && <DatePicker title={label} value={value} min={min} max={max} start={start} onPick={onChange} onClose={() => setOpen(false)} />}
    </div>
  )
}
