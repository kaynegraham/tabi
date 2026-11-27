import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth'
import { omikuji } from '../destinations/jp/omikuji'
import Sheet from './Sheet'

// Little hidden things. Konami code for a sakura storm, a few words typed anywhere for a downpour of emoji,
// and seven taps on the logo for today's omikuji.
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']
const WORDS: Record<string, string[]> = {
  ramen: ['🍜'],
  sushi: ['🍣'],
  neko: ['🐱', '😺'],
  daikoku: ['🏎️', '🚗', '🔥'],
  drift: ['🏎️', '💨'],
  matcha: ['🍵'],
  mochi: ['🍡'],
  sakura: ['🌸'],
  kitsune: ['🦊'],
  fuji: ['🗻'],
}

export const fx = (kind: string) => window.dispatchEvent(new CustomEvent('tabi:fx', { detail: kind }))

interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  spin: number
  s: number
  glyph: string
}

function rain(canvas: HTMLCanvasElement, glyphs: string[], count: number, ms: number) {
  const ctx = canvas.getContext('2d')!
  const dpr = window.devicePixelRatio || 1
  canvas.width = innerWidth * dpr
  canvas.height = innerHeight * dpr
  ctx.scale(dpr, dpr)
  const bits: Bit[] = Array.from({ length: count }, () => ({
    x: Math.random() * innerWidth,
    y: -40 - Math.random() * innerHeight * 0.6,
    vx: (Math.random() - 0.5) * 1.4,
    vy: 1.5 + Math.random() * 3,
    r: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.08,
    s: 18 + Math.random() * 22,
    glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
  }))
  const start = performance.now()
  let raf = 0
  const tick = (t: number) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    const fade = Math.min(1, (ms - (t - start)) / 800)
    ctx.globalAlpha = Math.max(0, fade)
    for (const b of bits) {
      b.x += b.vx + Math.sin((t + b.y) / 400) * 0.6
      b.y += b.vy
      b.r += b.spin
      ctx.save()
      ctx.translate(b.x, b.y)
      ctx.rotate(b.r)
      ctx.font = `${b.s}px system-ui, "Apple Color Emoji", "Segoe UI Emoji"`
      ctx.textAlign = 'center'
      ctx.fillText(b.glyph, 0, 0)
      ctx.restore()
    }
    if (t - start < ms) raf = requestAnimationFrame(tick)
    else ctx.clearRect(0, 0, innerWidth, innerHeight)
  }
  raf = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(raf)
}

export default function FunLayer() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stop = useRef<(() => void) | null>(null)
  const [fortune, setFortune] = useState(false)
  const { user } = useAuth()

  useEffect(() => {
    const play = (kind: string) => {
      if (kind === 'omikuji') return setFortune(true)
      if (!canvas.current) return
      stop.current?.()
      const glyphs = kind === 'sakura' || kind === 'konami' ? ['🌸', '🌸', '🌸', '✿'] : WORDS[kind] ?? ['✨']
      stop.current = rain(canvas.current, glyphs, kind === 'konami' ? 90 : 55, kind === 'konami' ? 7000 : 4500)
    }

    let konami = 0
    let typed = ''
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (/^(input|textarea|select)$/i.test(target.tagName) || target.isContentEditable) return
      konami = e.key.toLowerCase() === KONAMI[konami].toLowerCase() ? konami + 1 : e.key === KONAMI[0] ? 1 : 0
      if (konami === KONAMI.length) {
        konami = 0
        play('konami')
      }
      if (e.key.length === 1) {
        typed = (typed + e.key.toLowerCase()).slice(-10)
        for (const w of Object.keys(WORDS)) if (typed.endsWith(w)) play(w)
      }
    }

    let taps = 0
    let timer: ReturnType<typeof setTimeout>
    const click = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-logo]')) return
      taps++
      clearTimeout(timer)
      timer = setTimeout(() => (taps = 0), 2500)
      if (taps >= 7) {
        taps = 0
        play('omikuji')
      }
    }
    const custom = (e: Event) => play((e as CustomEvent<string>).detail)

    window.addEventListener('keydown', key)
    document.addEventListener('click', click)
    window.addEventListener('tabi:fx', custom)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('click', click)
      window.removeEventListener('tabi:fx', custom)
      stop.current?.()
    }
  }, [])

  return (
    <>
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-[80] h-full w-full" aria-hidden />
      {fortune && <Omikuji uid={user?.uid ?? 'guest'} onClose={() => setFortune(false)} />}
    </>
  )
}

export function Omikuji({ uid, onClose }: { uid: string; onClose: () => void }) {
  const today = new Date().toISOString().slice(0, 10)
  const f = omikuji(uid, today)
  return (
    <Sheet title="Today's omikuji" onClose={onClose}>
      <div className="mx-auto flex max-w-xs flex-col items-center gap-3 rounded-3xl border border-line bg-surface2 p-6 text-center">
        <div className="display text-8xl leading-none font-semibold" style={{ color: f.luck >= 4 ? 'var(--accent)' : undefined, writingMode: 'horizontal-tb' }}>
          {f.jp}
        </div>
        <div className="text-lg font-semibold">{f.en}</div>
        <p className="text-sm text-muted">{f.blurb}</p>
        <dl className="mt-2 grid w-full grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-left text-sm">
          <dt className="text-muted">Lucky item</dt>
          <dd>{f.item}</dd>
          <dt className="text-muted">Lucky line</dt>
          <dd>{f.line}</dd>
          <dt className="text-muted">Lucky number</dt>
          <dd>{f.number}</dd>
        </dl>
      </div>
      <p className="mt-3 text-center text-xs text-muted">One slip a day, the same all day. Tie a bad one to a branch at a shrine.</p>
    </Sheet>
  )
}
