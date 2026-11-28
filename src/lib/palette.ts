// Traditional Japanese colours, muted to sit on washi and sumi: ai, matcha, shu, kincha, fuji, sabiseiji, kurenai, cha.
export const WAGARA = ['#3e5a80', '#6f8a4b', '#b4432c', '#b08a2e', '#8b6fa0', '#4f7a78', '#a2475a', '#8a5a3b']

const hash = (s: string) => [...s.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 17)

export const colourFor = (key: string) => WAGARA[hash(key) % WAGARA.length]

export function withAlpha(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}
