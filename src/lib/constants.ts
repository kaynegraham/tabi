import type { Category, Priority } from '../types'

export const CATEGORIES: { value: Category; label: string; icon: string; hue: number }[] = [
  { hue: 28, value: 'food', label: 'Food', icon: '🍜' },
  { hue: 350, value: 'sight', label: 'Sight', icon: '⛩️' },
  { hue: 215, value: 'cars', label: 'Cars', icon: '🏎️' },
  { hue: 140, value: 'hike', label: 'Hike', icon: '🥾' },
  { hue: 280, value: 'shopping', label: 'Shopping', icon: '🛍️' },
  { hue: 45, value: 'nightlife', label: 'Nightlife', icon: '🍶' },
  { hue: 175, value: 'onsen', label: 'Onsen', icon: '♨️' },
  { hue: 220, value: 'other', label: 'Other', icon: '📌' },
]

export const PRIORITIES: { value: Priority; label: string; rank: number; hint: string }[] = [
  { value: 'must', label: 'Big one', rank: 0, hint: 'The main thing of the day. Shown biggest on the map.' },
  { value: 'keen', label: 'Medium', rank: 1, hint: 'Really want to, but it can flex.' },
  { value: 'maybe', label: 'Small stop', rank: 2, hint: 'A snack, a shop or a look if we are nearby.' },
]

export const category = (c: Category) => CATEGORIES.find((x) => x.value === c) ?? CATEGORIES[CATEGORIES.length - 1]
export const priority = (p: Priority) => PRIORITIES.find((x) => x.value === p) ?? PRIORITIES[1]
