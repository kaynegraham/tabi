// Camera RAW files cannot be shown by a browser, but almost all of them (CR2, CR3, NEF, ARW, DNG, ORF, RW2, RAF, PEF...)
// carry a full-size JPEG that the camera made for its own screen. This finds those JPEGs inside the file's bytes.
// It works by walking JPEG structure, not by trusting any one maker's layout, so it needs no per-brand code.
// Pure byte logic with no browser calls, so the import script uses it too.

export interface Embedded {
  start: number
  end: number
}

// Lossless, arithmetic and hierarchical JPEG are what RAW sensor data is stored as. Browsers cannot show them.
const VIEWABLE_SOF = new Set([0xc0, 0xc1, 0xc2])
const ANY_SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

// Where the JPEG that starts at `start` ends, or null when it is damaged or is not a kind a browser can show.
function jpegEnd(b: Uint8Array, start: number): number | null {
  const n = b.length
  let p = start + 2
  let sawFrame = false
  while (p + 1 < n) {
    if (b[p] !== 0xff) return null
    while (b[p + 1] === 0xff && p + 2 < n) p++ // padding
    const m = b[p + 1]
    // the end marker needs no length, and may be the very last two bytes of the file
    if (m === 0xd9) return sawFrame ? p + 2 : null
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      p += 2
      continue
    }
    if (p + 3 >= n) return null
    const len = (b[p + 2] << 8) | b[p + 3]
    if (len < 2) return null
    if (ANY_SOF.has(m)) {
      if (!VIEWABLE_SOF.has(m)) return null
      sawFrame = true
    }
    p += 2 + len
    if (m === 0xda) {
      // entropy-coded data runs until the next real marker (a 0xFF followed by neither 0x00 nor a restart marker)
      for (;;) {
        const f = b.indexOf(0xff, p)
        if (f < 0 || f + 1 >= n) return null
        const nx = b[f + 1]
        if (nx === 0x00 || (nx >= 0xd0 && nx <= 0xd7)) p = f + 2
        else if (nx === 0xff) p = f + 1
        else {
          p = f
          break
        }
      }
    }
  }
  return null
}

// Every viewable JPEG inside the file, biggest first. The biggest is normally the camera's full preview.
export function embeddedJpegs(b: Uint8Array, minBytes = 4_000): Embedded[] {
  const found: Embedded[] = []
  let i = 0
  while (i < b.length - 4) {
    const f = b.indexOf(0xff, i)
    if (f < 0 || f + 3 >= b.length) break
    if (b[f + 1] === 0xd8 && b[f + 2] === 0xff) {
      const end = jpegEnd(b, f)
      if (end && end - f >= minBytes) {
        found.push({ start: f, end })
        i = end
        continue
      }
    }
    i = f + 1
  }
  return found.sort((a, c) => c.end - c.start - (a.end - a.start))
}
