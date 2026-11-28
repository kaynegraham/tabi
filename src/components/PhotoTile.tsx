import { memo, useRef } from 'react'
import { photoIcon } from '../lib/photoCategories'
import Icon from './Icon'
import type { Photo } from '../types'

interface Props {
  p: Photo
  picking: boolean
  picked: boolean
  onOpen: (p: Photo) => void
  onToggle: (id: string) => void
}

// One square in the photo grid. Memoised, so choosing or hearting one photo does not redraw the thousands around it.
function Tile({ p, picking, picked, onOpen, onToggle }: Props) {
  const held = useRef<ReturnType<typeof setTimeout>>(undefined)
  const justHeld = useRef(false)
  const stop = () => clearTimeout(held.current)
  return (
    <button
      className={`group relative aspect-square touch-manipulation overflow-hidden rounded-xl bg-surface2 transition-transform duration-150 active:scale-[0.97] ${picked ? 'outline-3 -outline-offset-3 outline-accent' : ''}`}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return
        justHeld.current = false
        held.current = setTimeout(() => {
          justHeld.current = true
          navigator.vibrate?.(15)
          onToggle(p.id)
        }, 450)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (justHeld.current) return void (justHeld.current = false)
        if (picking) onToggle(p.id)
        else onOpen(p)
      }}
    >
      {p.thumb ? (
        <img src={p.thumb} alt={p.caption} loading="lazy" decoding="async" className={`h-full w-full object-cover transition duration-200 ${picked ? 'scale-90 rounded-lg' : ''}`} />
      ) : (
        <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted">
          <span className="text-2xl">{p.video ? '🎬' : '🖼️'}</span>
          <span className="text-[10px] font-semibold tracking-wide uppercase">{p.name?.split('.').pop() ?? (p.video ? 'video' : 'photo')}</span>
        </span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/45 to-transparent" />
      <span className="absolute bottom-1 left-1.5 text-[13px] drop-shadow">{photoIcon(p.category)}</span>
      {p.video && (
        <span className="absolute top-1 left-1 flex items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
          ▶{p.duration ? ` ${Math.floor(p.duration / 60)}:${String(p.duration % 60).padStart(2, '0')}` : ''}
        </span>
      )}
      {p.fav && !picking && <span className="absolute top-1 right-1.5 text-sm text-rose-400 drop-shadow">♥</span>}
      {picking && (
        <span className={`absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${picked ? 'border-accent bg-accent text-white' : 'border-white/80 bg-black/30'}`}>
          {picked && <Icon name="check" className="h-3.5 w-3.5" />}
        </span>
      )}
      {p.lat !== undefined && <span className="absolute right-1.5 bottom-1 text-[11px] drop-shadow">📍</span>}
    </button>
  )
}

export default memo(Tile)
