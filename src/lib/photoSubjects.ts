import type { Photo } from '../types'

// What a photo is of, as the on-device sorter sees it. Kept apart from the photo's album (its category), so grouping
// photos by camera or by a name someone typed is never undone by the sorter.
export const SUBJECTS: { id: string; label: string; icon: string; categories: string[] }[] = [
  { id: 'people', label: 'People', icon: '🙂', categories: ['People'] },
  { id: 'cars', label: 'Cars', icon: '🏎️', categories: ['Cars'] },
  { id: 'places', label: 'Places', icon: '⛩️', categories: ['Sights', 'Nature'] },
  { id: 'food', label: 'Food', icon: '🍜', categories: ['Food'] },
  { id: 'stays', label: 'Stays and travel', icon: '🛏️', categories: ['Hotel', 'Transport'] },
  { id: 'signs', label: 'Signs and menus', icon: '🪧', categories: ['Signs & menus'] },
  { id: 'shopping', label: 'Shopping', icon: '🛍️', categories: ['Shopping'] },
]

const SUBJECT_CATEGORIES = new Set(SUBJECTS.flatMap((s) => s.categories))

// Albums that only mean "not sorted yet", which the sorter may fill in
const DEFAULT_ALBUMS = new Set(['Photos', 'Other', ''])

// The sorter's guess, or the album when someone already filed the photo under a subject by hand
export const subjectOf = (p: Photo): string | undefined => p.autoCategory ?? (SUBJECT_CATEGORIES.has(p.category) ? p.category : undefined)

export const matchesSubject = (p: Photo, id: string) => {
  const s = SUBJECTS.find((x) => x.id === id)
  const subject = subjectOf(p)
  return Boolean(s && subject && s.categories.includes(subject))
}

// Not scanned yet: no guess or no rating
export const needsScan = (p: Photo) => !p.video && Boolean(p.thumb) && (p.autoCategory === undefined || p.quality === undefined)

// What the sorter writes for one photo. The album only changes when it was a default one or the photo was added with
// "Sort for me", and never when someone picked it by hand.
export function sortPatch(p: Photo, g: { category: string; score: number; quality: number; look: string }): Partial<Photo> {
  const patch: Partial<Photo> = { autoCategory: g.category, autoScore: g.score, quality: g.quality, look: g.look, autoSort: false }
  if (!p.categoryByHand && (p.autoSort || DEFAULT_ALBUMS.has(p.category))) patch.category = g.category
  return patch
}
