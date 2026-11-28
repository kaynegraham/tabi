import type { Category, Priority } from '../types'

export interface TemplateIdea {
  title: string
  city: string
  category: Category
  priority?: Priority
  // zero-based day of the trip it starts on
  day?: number
  notes?: string
}

export interface Template {
  id: string
  // destination country (ISO code); sets the trip's country, currency and time zone
  country?: string
  emoji: string
  name: string
  blurb: string
  days: number
  stops: { city: string; from: number; to: number }[]
  ideas: TemplateIdea[]
}

// Starting points. Photos and map pins for each place are looked up automatically once the trip opens.
export const TEMPLATES: Template[] = [
  {
    id: 'tokyo5',
    country: 'JP',
    emoji: '🗼',
    name: 'Tokyo in 5 days',
    blurb: 'The greatest hits plus food, arcades and night lights.',
    days: 5,
    stops: [{ city: 'Tokyo', from: 0, to: 4 }],
    ideas: [
      { title: 'Senso-ji', city: 'Tokyo', category: 'sight', priority: 'must', day: 0 },
      { title: 'Tokyo Skytree', city: 'Tokyo', category: 'sight', priority: 'keen', day: 0 },
      { title: 'Meiji Jingu', city: 'Tokyo', category: 'sight', priority: 'must', day: 1 },
      { title: 'Takeshita Street', city: 'Tokyo', category: 'shopping', priority: 'keen', day: 1 },
      { title: 'Shibuya Crossing', city: 'Tokyo', category: 'sight', priority: 'must', day: 1 },
      { title: 'Ichiran Shibuya', city: 'Tokyo', category: 'food', priority: 'must', day: 1 },
      { title: 'teamLab Planets', city: 'Tokyo', category: 'sight', priority: 'must', day: 2 },
      { title: 'Toyosu Fish Market', city: 'Tokyo', category: 'food', priority: 'keen', day: 2 },
      { title: 'Akihabara', city: 'Tokyo', category: 'shopping', priority: 'keen', day: 3 },
      { title: 'Ueno Park', city: 'Tokyo', category: 'sight', priority: 'maybe', day: 3 },
      { title: 'Shinjuku Golden Gai', city: 'Tokyo', category: 'nightlife', priority: 'must', day: 3 },
      { title: 'Omoide Yokocho', city: 'Tokyo', category: 'food', priority: 'keen', day: 3 },
      { title: 'Shimokitazawa', city: 'Tokyo', category: 'shopping', priority: 'maybe', day: 4 },
      { title: 'Yanaka Ginza', city: 'Tokyo', category: 'food', priority: 'maybe', day: 4 },
      { title: 'Tokyo Metropolitan Government Building', city: 'Tokyo', category: 'sight', priority: 'maybe', day: 4, notes: 'Free observation deck' },
    ],
  },
  {
    id: 'kansai6',
    country: 'JP',
    emoji: '⛩️',
    name: 'Kyoto and Osaka, 6 days',
    blurb: 'Temples, bamboo, street food and Dotonbori at night.',
    days: 6,
    stops: [
      { city: 'Kyoto', from: 0, to: 3 },
      { city: 'Osaka', from: 4, to: 5 },
    ],
    ideas: [
      { title: 'Fushimi Inari Taisha', city: 'Kyoto', category: 'sight', priority: 'must', day: 0, notes: 'Go early or late to beat the crowds' },
      { title: 'Kiyomizu-dera', city: 'Kyoto', category: 'sight', priority: 'must', day: 1 },
      { title: 'Gion', city: 'Kyoto', category: 'sight', priority: 'keen', day: 1 },
      { title: 'Nishiki Market', city: 'Kyoto', category: 'food', priority: 'keen', day: 1 },
      { title: 'Arashiyama Bamboo Grove', city: 'Kyoto', category: 'sight', priority: 'must', day: 2 },
      { title: 'Kinkaku-ji', city: 'Kyoto', category: 'sight', priority: 'must', day: 2 },
      { title: 'Nara Park', city: 'Kyoto', category: 'sight', priority: 'keen', day: 3, notes: 'Day trip, deer and Todai-ji' },
      { title: 'Osaka Castle', city: 'Osaka', category: 'sight', priority: 'keen', day: 4 },
      { title: 'Dotonbori', city: 'Osaka', category: 'nightlife', priority: 'must', day: 4 },
      { title: 'Kuromon Ichiba Market', city: 'Osaka', category: 'food', priority: 'keen', day: 5 },
      { title: 'Shinsekai', city: 'Osaka', category: 'food', priority: 'maybe', day: 5 },
      { title: 'Umeda Sky Building', city: 'Osaka', category: 'sight', priority: 'maybe', day: 5 },
    ],
  },
  {
    id: 'cars7',
    country: 'JP',
    emoji: '🏎️',
    name: 'Car lovers\' Japan, 7 days',
    blurb: 'Parking areas, museums, mountain roads and a racetrack.',
    days: 7,
    stops: [
      { city: 'Tokyo', from: 0, to: 3 },
      { city: 'Hakone', from: 4, to: 4 },
      { city: 'Tokyo', from: 5, to: 6 },
    ],
    ideas: [
      { title: 'Daikoku Parking Area', city: 'Yokohama', category: 'cars', priority: 'must', day: 0, notes: 'Friday and Saturday nights are best' },
      { title: 'Tatsumi Parking Area', city: 'Tokyo', category: 'cars', priority: 'keen', day: 1 },
      { title: 'Toyota Mega Web', city: 'Tokyo', category: 'cars', priority: 'keen', day: 2 },
      { title: 'Nissan Crossing', city: 'Tokyo', category: 'cars', priority: 'keen', day: 2 },
      { title: 'Honda Welcome Plaza Aoyama', city: 'Tokyo', category: 'cars', priority: 'maybe', day: 2 },
      { title: 'Super Autobacs Tokyo Bay', city: 'Tokyo', category: 'cars', priority: 'maybe', day: 3 },
      { title: 'Akihabara', city: 'Tokyo', category: 'shopping', priority: 'maybe', day: 3 },
      { title: 'Hakone Turnpike', city: 'Hakone', category: 'cars', priority: 'must', day: 4 },
      { title: 'Daikanzan Scenic Spot', city: 'Hakone', category: 'cars', priority: 'keen', day: 4 },
      { title: 'Owakudani', city: 'Hakone', category: 'sight', priority: 'keen', day: 4 },
      { title: 'Fuji Speedway', city: 'Oyama', category: 'cars', priority: 'keen', day: 5 },
      { title: 'Ichiran Shibuya', city: 'Tokyo', category: 'food', priority: 'keen', day: 6 },
    ],
  },
]
