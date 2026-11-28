import type { Photo } from '../types'

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

const blob = (c: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/jpeg', 0.92))

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height)
  const sw = w / s
  const sh = h / s
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

const wrap = (ctx: CanvasRenderingContext2D, text: string, width: number) => {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines.slice(0, 2)
}

// A photo on a postcard with where and when, ready to send to someone.
export async function postcard(photo: Photo, tripName: string, when: string, src: string = photo.src ?? photo.thumb): Promise<Blob> {
  await document.fonts.load('600 64px "Fraunces Variable"').catch(() => {})
  const img = await load(src)
  const c = document.createElement('canvas')
  c.width = 1800
  c.height = 1260
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f5eddc'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = 'rgba(120,90,50,0.06)'
  for (let i = 0; i < 900; i++) ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2)

  cover(ctx, img, 70, 70, 1660, 930)
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'
  ctx.lineWidth = 3
  ctx.strokeRect(70, 70, 1660, 930)

  ctx.fillStyle = '#2a2118'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '600 72px "Fraunces Variable", Georgia, serif'
  const place = photo.caption || photo.place || photo.city || tripName
  const lines = wrap(ctx, place, 1100)
  lines.forEach((l, i) => ctx.fillText(l, 70, 1090 + i * 80))
  ctx.font = '500 38px "Inter Variable", system-ui, sans-serif'
  ctx.fillStyle = '#7a6a55'
  ctx.fillText([photo.city, when].filter(Boolean).join('  ·  '), 70, 1090 + lines.length * 80 + 18)

  // stamp
  ctx.save()
  ctx.translate(1470, 1030)
  ctx.rotate(-0.07)
  ctx.strokeStyle = '#c8432f'
  ctx.lineWidth = 5
  ctx.setLineDash([14, 8])
  ctx.strokeRect(0, 0, 240, 190)
  ctx.setLineDash([])
  ctx.fillStyle = '#c8432f'
  ctx.font = '700 96px "Hiragino Mincho ProN", "Noto Serif JP", serif'
  ctx.textAlign = 'center'
  ctx.fillText('旅', 120, 105)
  ctx.font = '600 26px "Inter Variable", sans-serif'
  ctx.fillText(tripName.slice(0, 16).toUpperCase(), 120, 155)
  ctx.restore()
  return blob(c)
}

export interface SummaryLine {
  big: string
  label: string
}

// A square-ish card with the trip's headline numbers for sharing.
export async function summaryCard(title: string, sub: string, lines: SummaryLine[], hero?: string): Promise<Blob> {
  await document.fonts.load('600 64px "Fraunces Variable"').catch(() => {})
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = 1350
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 1080, 1350)
  g.addColorStop(0, '#f0473a')
  g.addColorStop(1, '#ff8a4c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, c.width, c.height)

  let top = 90
  if (hero) {
    const img = await load(hero).catch(() => null)
    if (img) {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(70, 70, 940, 370, 36)
      ctx.clip()
      cover(ctx, img, 70, 70, 940, 370)
      ctx.restore()
      top = 490
    }
  }
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = '600 84px "Fraunces Variable", Georgia, serif'
  ctx.fillText(title, 70, top + 80)
  ctx.font = '500 36px "Inter Variable", system-ui, sans-serif'
  ctx.globalAlpha = 0.85
  ctx.fillText(sub, 70, top + 135)
  ctx.globalAlpha = 1

  const cols = 2
  const startY = top + 190
  const cell = (1080 - 140) / cols
  lines.slice(0, 6).forEach((l, i) => {
    const x = 70 + (i % cols) * cell
    const y = startY + Math.floor(i / cols) * 180
    ctx.font = '600 92px "Fraunces Variable", Georgia, serif'
    ctx.fillText(l.big, x, y + 70)
    ctx.font = '500 32px "Inter Variable", system-ui, sans-serif'
    ctx.globalAlpha = 0.85
    ctx.fillText(l.label, x, y + 120)
    ctx.globalAlpha = 1
  })
  ctx.font = '600 30px "Inter Variable", system-ui, sans-serif'
  ctx.globalAlpha = 0.7
  ctx.fillText('Made with Tabi', 70, 1290)
  return blob(c)
}

export async function shareImage(image: Blob, filename: string, title: string) {
  const file = new File([image], filename, { type: image.type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(image)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

// A poster of the best photos: the trip's name and dates on top, the photos in a grid, a place under each.
export async function bestOfSheet(title: string, sub: string, picks: { src: string; label: string }[]): Promise<Blob> {
  await document.fonts.load('600 64px "Fraunces Variable"').catch(() => {})
  const imgs = await Promise.all(picks.map((p) => load(p.src).catch(() => null)))
  const cols = picks.length <= 6 ? 2 : 3
  const gap = 14
  const cell = cols === 2 ? 480 : 320
  const rows = Math.ceil(picks.length / cols)
  const width = 70 * 2 + cols * cell + (cols - 1) * gap
  const head = 300
  const c = document.createElement('canvas')
  c.width = width
  c.height = head + rows * (cell + gap) + 150
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#16120e'
  ctx.fillRect(0, 0, c.width, c.height)

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#ff8a4c'
  ctx.font = '600 34px "Inter Variable", system-ui, sans-serif'
  ctx.fillText('BEST OF', 70, 110)
  ctx.fillStyle = '#fff'
  ctx.font = '600 84px "Fraunces Variable", Georgia, serif'
  ctx.fillText(wrap(ctx, title, width - 140)[0] ?? title, 70, 205)
  ctx.fillStyle = 'rgba(255,255,255,0.65)'
  ctx.font = '500 36px "Inter Variable", system-ui, sans-serif'
  ctx.fillText(sub, 70, 262)

  picks.forEach((p, i) => {
    const x = 70 + (i % cols) * (cell + gap)
    const y = head + Math.floor(i / cols) * (cell + gap)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, cell, cell, 22)
    ctx.clip()
    const img = imgs[i]
    if (img) cover(ctx, img, x, y, cell, cell)
    else {
      ctx.fillStyle = '#2a241c'
      ctx.fillRect(x, y, cell, cell)
    }
    if (p.label) {
      const g = ctx.createLinearGradient(0, y + cell - 90, 0, y + cell)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.72)')
      ctx.fillStyle = g
      ctx.fillRect(x, y + cell - 90, cell, 90)
      ctx.fillStyle = '#fff'
      ctx.font = `600 ${cols === 2 ? 30 : 24}px "Inter Variable", system-ui, sans-serif`
      ctx.fillText(wrap(ctx, p.label, cell - 36)[0] ?? '', x + 18, y + cell - 20)
    }
    ctx.restore()
  })

  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = '500 30px "Inter Variable", system-ui, sans-serif'
  ctx.fillText('Made with Tabi', 70, c.height - 60)
  return blob(c)
}
