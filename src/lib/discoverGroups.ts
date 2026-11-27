import type { WikiKind } from '../../api/_lib/discover-core'
import type { Category } from '../types'

// What Discover can show. "wiki" presets rank notable places from Wikipedia (with photos); "query" presets
// search OpenStreetMap for named places near the city (restaurants, bars, shops), optionally narrowed by a tag.
type Preset = { id: string; label: string; category: Category } & ({ wiki: WikiKind } | { query: string; tag?: string; wide?: boolean })

export interface Group {
  key: string
  label: string
  icon: string
  presets: Preset[]
}

export const GROUPS: Group[] = [
  { key: 'highlights', label: 'Highlights', icon: '✨', presets: [{ id: 'top', label: 'Top places', wiki: 'highlights', category: 'sight' }] },
  {
    key: 'sights',
    label: 'Sights',
    icon: '⛩️',
    presets: [
      { id: 'religious', label: 'Temples & shrines', wiki: 'religious', category: 'sight' },
      { id: 'castles', label: 'Castles & palaces', wiki: 'castles', category: 'sight' },
      { id: 'culture', label: 'Museums & galleries', wiki: 'culture', category: 'sight' },
      { id: 'views', label: 'Towers & views', wiki: 'views', category: 'sight' },
      { id: 'family', label: 'Zoos & aquariums', wiki: 'family', category: 'sight' },
    ],
  },
  {
    key: 'nature',
    label: 'Nature',
    icon: '🥾',
    presets: [
      { id: 'parks', label: 'Parks & gardens', wiki: 'parks', category: 'sight' },
      { id: 'mountains', label: 'Mountains & hikes', wiki: 'mountains', category: 'hike' },
      { id: 'water', label: 'Lakes & coast', wiki: 'water', category: 'sight' },
    ],
  },
  {
    key: 'food',
    label: 'Food',
    icon: '🍜',
    presets: [
      { id: 'ramen', label: 'Ramen', query: 'ramen', tag: 'amenity:restaurant', category: 'food' },
      { id: 'sushi', label: 'Sushi', query: 'sushi', category: 'food' },
      { id: 'izakaya', label: 'Izakaya', query: 'izakaya', category: 'food' },
      { id: 'yakiniku', label: 'Yakiniku', query: 'yakiniku', category: 'food' },
      { id: 'tempura', label: 'Tempura & tonkatsu', query: 'tempura', category: 'food' },
      { id: 'okonomiyaki', label: 'Okonomiyaki', query: 'okonomiyaki', category: 'food' },
      { id: 'takoyaki', label: 'Takoyaki', query: 'takoyaki', category: 'food' },
      { id: 'cafe', label: 'Cafes', query: 'coffee', tag: 'amenity:cafe', category: 'food' },
      { id: 'matcha', label: 'Matcha & sweets', query: 'matcha', category: 'food' },
    ],
  },
  {
    key: 'nightlife',
    label: 'Nightlife',
    icon: '🍶',
    presets: [
      { id: 'bars', label: 'Bars', query: 'bar', tag: 'amenity:bar', category: 'nightlife' },
      { id: 'whisky', label: 'Whisky bars', query: 'whisky', category: 'nightlife' },
      { id: 'karaoke', label: 'Karaoke', query: 'karaoke', category: 'nightlife' },
      { id: 'clubs', label: 'Clubs', query: 'club', tag: 'amenity:nightclub', category: 'nightlife' },
    ],
  },
  {
    key: 'shopping',
    label: 'Shopping',
    icon: '🛍️',
    presets: [
      { id: 'markets', label: 'Markets & streets', wiki: 'shopping', category: 'shopping' },
      { id: 'electronics', label: 'Electronics', query: 'electronics', tag: 'shop:electronics', category: 'shopping' },
      { id: 'vintage', label: 'Vintage & thrift', query: 'vintage', tag: 'shop', category: 'shopping' },
      { id: 'anime', label: 'Anime & games', query: 'anime', category: 'shopping' },
      { id: 'arcade', label: 'Arcades', query: 'arcade', tag: 'leisure:amusement_arcade', category: 'other' },
      { id: 'dept', label: 'Department stores', query: 'department store', category: 'shopping' },
    ],
  },
  {
    key: 'cars',
    label: 'Cars',
    icon: '🏎️',
    presets: [
      { id: 'pa', label: 'Parking areas (PA)', query: 'parking area', tag: 'highway:rest_area,highway:services', wide: true, category: 'cars' },
      { id: 'tuning', label: 'Tuning shops', query: 'tuning', wide: true, category: 'cars' },
      { id: 'circuit', label: 'Racing circuits', query: 'circuit', wide: true, category: 'cars' },
      { id: 'carmuseum', label: 'Car museums', query: 'automobile museum', wide: true, category: 'cars' },
    ],
  },
  {
    key: 'onsen',
    label: 'Onsen',
    icon: '♨️',
    presets: [
      { id: 'onsen', label: 'Onsen & baths', query: 'onsen', tag: 'amenity:public_bath', category: 'onsen' },
      { id: 'hotsprings', label: 'Hot spring areas', wiki: 'onsen', category: 'onsen' },
      { id: 'ryokan', label: 'Ryokan', query: 'ryokan', category: 'other' },
    ],
  },
]

export const findPreset = (id: string) => GROUPS.flatMap((g) => g.presets).find((p) => p.id === id)
