import { useEffect, useState } from 'react'

// Washi (light) or Sumi (dark). Follows the phone unless the person picked one; the choice is a class on <html>.
const KEY = 'tabi:theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const PAPER = '#f3efe7'
const INK = '#141412'

export function isDark() {
  const root = document.documentElement
  if (root.classList.contains('dark')) return true
  if (root.classList.contains('light')) return false
  return media().matches
}

function paintBar() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark() ? INK : PAPER)
}

export function applySavedTheme() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(KEY)
  } catch {
    // storage unavailable: follow the phone
  }
  const root = document.documentElement
  root.classList.toggle('dark', saved === 'dark')
  root.classList.toggle('light', saved === 'light')
  paintBar()
  media().addEventListener('change', paintBar)
}

export function toggleTheme() {
  const dark = !isDark()
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.classList.toggle('light', !dark)
  try {
    localStorage.setItem(KEY, dark ? 'dark' : 'light')
  } catch {
    // storage unavailable: the choice lasts until the page closes
  }
  paintBar()
}

export function useDark() {
  const [dark, setDark] = useState(isDark)
  useEffect(() => {
    const update = () => setDark(isDark())
    const o = new MutationObserver(update)
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    media().addEventListener('change', update)
    return () => {
      o.disconnect()
      media().removeEventListener('change', update)
    }
  }, [])
  return dark
}
