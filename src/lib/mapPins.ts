import type { Map as MapLibre } from 'maplibre-gl'

export interface PinSpec {
  key: string
  lat: number
  lon: number
  title: string
  // an emoji, or the stop number on a day's route
  icon: string
  color: string
  size: number
  // lower is more important: it decides who keeps a label when names would overlap
  rank: number
  on: boolean
  done?: boolean
  hotel?: boolean
}

// A Google Maps style teardrop pin with the place name beside it. The teardrop is a rotated square with three round corners.
// Fades a pin's name in or out without rebuilding the pin.
export function setLabel(el: HTMLElement, on: boolean, width = 150) {
  el.dataset.labelled = on ? '1' : '0'
  const label = el.querySelector('span:last-child') as HTMLElement | null
  if (!label) return
  label.style.maxWidth = `${width}px`
  label.style.opacity = on ? '1' : '0'
  label.style.visibility = on ? 'visible' : 'hidden'
}

export function makePin(s: PinSpec, labelled: boolean, light: boolean) {
  const size = s.size + (s.on ? 6 : 0)
  // the map positions `el` with its transform, so anything animated goes on `box` inside it
  const el = document.createElement('div')
  el.style.cssText = `width:${size}px;height:${Math.round(size * 1.28)}px;cursor:pointer`
  el.title = s.title
  const box = document.createElement('div')
  box.style.cssText = `position:relative;width:100%;height:100%;transition:scale .15s ease;transform-origin:50% 100%;${s.done ? 'opacity:.65;' : ''}`
  el.appendChild(box)
  const drop = document.createElement('div')
  drop.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${s.color};border:${s.on ? 3 : 2.5}px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,${s.on ? 0.7 : 0.5})${s.on ? ',0 0 0 5px rgba(255,255,255,.28)' : ''};box-sizing:border-box`
  const icon = document.createElement('span')
  icon.textContent = s.icon
  icon.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform:rotate(45deg);font:${/^\d+$/.test(s.icon) ? '800' : '400'} ${Math.round(size * 0.46)}px Inter,sans-serif;color:#fff;line-height:1`
  drop.appendChild(icon)
  box.appendChild(drop)

  const label = document.createElement('span')
  label.textContent = s.title
  const text = light ? '#1f2328' : '#fff'
  const halo = light ? '#fff' : '#0b0d12'
  label.style.cssText = `position:absolute;left:${size + 6}px;top:${Math.round(size / 2 - 9)}px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:none;transition:opacity .2s ease,visibility .2s;font:${s.hotel || s.rank <= 1 ? 700 : 600} ${s.rank <= 1 ? 13 : 12}px Inter,sans-serif;color:${text};text-shadow:-1.5px 0 ${halo},1.5px 0 ${halo},0 -1.5px ${halo},0 1.5px ${halo},0 0 6px ${halo};opacity:${labelled ? 1 : 0};visibility:${labelled ? 'visible' : 'hidden'}`
  box.appendChild(label)
  el.dataset.labelled = labelled ? '1' : '0'

  // names hidden to avoid clutter appear when you point at a pin
  el.addEventListener('mouseenter', () => {
    box.style.scale = '1.12'
    label.style.opacity = '1'
    label.style.visibility = 'visible'
  })
  el.addEventListener('mouseleave', () => {
    box.style.scale = ''
    setLabel(el, el.dataset.labelled === '1')
  })
  return el
}

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}
const hit = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

// Which pins get their name shown: the most important first, skipping any that would land on another name or pin.
export function pickLabels(m: MapLibre, pins: PinSpec[], blockers: { lat: number; lon: number; r: number }[], zoom: number): Map<string, number> {
  const placed: Box[] = []
  const solid: Box[] = []
  const at = (lon: number, lat: number) => m.project([lon, lat])
  for (const b of blockers) {
    const p = at(b.lon, b.lat)
    solid.push({ x0: p.x - b.r, y0: p.y - b.r, x1: p.x + b.r, y1: p.y + b.r })
  }
  for (const s of pins) {
    const p = at(s.lon, s.lat)
    const size = s.size + (s.on ? 6 : 0)
    solid.push({ x0: p.x - size / 2, y0: p.y - size * 1.28, x1: p.x + size / 2, y1: p.y })
  }
  const out = new Map<string, number>()
  const natural = (t: string) => Math.min(150, t.length * 7 + 8)
  for (const s of [...pins].sort((a, b) => a.rank - b.rank)) {
    const minZoom = s.on || s.rank <= 1.5 ? 0 : s.rank <= 2 ? 9.5 : 11
    if (zoom < minZoom) continue
    const p = at(s.lon, s.lat)
    const size = s.size + (s.on ? 6 : 0)
    const x0 = p.x + size / 2 + 6
    const y0 = p.y - size * 1.28 + size / 2 - 9
    const own = { x0: p.x - size / 2, y0: p.y - size * 1.28, x1: p.x + size / 2, y1: p.y }
    // try the full name first, then shorter versions, before giving up on a name
    for (const w of [natural(s.title), 104, 68]) {
      if (w > natural(s.title)) continue
      const box = { x0, y0, x1: x0 + w, y1: y0 + 18 }
      const blocked = placed.some((b) => hit(box, b)) || solid.some((b) => hit(box, b) && !(b.x0 === own.x0 && b.y0 === own.y0))
      if (s.on || !blocked) {
        placed.push(box)
        out.set(s.key, w)
        break
      }
    }
  }
  return out
}
