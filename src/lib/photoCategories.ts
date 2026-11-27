import { isRaw, isVideo } from '../../api/_lib/formats'

export const PHOTO_CATEGORIES: { value: string; icon: string }[] = [
  { value: 'Food', icon: '🍜' },
  { value: 'Cars', icon: '🏎️' },
  { value: 'Sights', icon: '⛩️' },
  { value: 'Nature', icon: '🌿' },
  { value: 'Hotel', icon: '🛏️' },
  { value: 'Transport', icon: '🚆' },
  { value: 'Shopping', icon: '🛍️' },
  { value: 'People', icon: '🙂' },
  { value: 'Signs & menus', icon: '🪧' },
  { value: 'Photos', icon: '📷' },
  { value: 'Videos', icon: '🎬' },
  { value: 'RAW', icon: '🎞️' },
  { value: 'Other', icon: '📷' },
]

// Photos, videos and RAW files kept apart, for sorting an import by what each file is
export const kindOf = (name: string) => (isVideo(name) ? 'Videos' : isRaw(name) ? 'RAW' : 'Photos')
export const photoIcon = (c: string) => PHOTO_CATEGORIES.find((x) => x.value === c)?.icon ?? '📷'
