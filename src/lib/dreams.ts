import { addDays } from './dates'

// Places to dream about for the next trip. `cities` is how Tabi knows you have already been (it matches the cities in your trip).
export interface Dream {
  id: string
  emoji: string
  name: string
  blurb: string
  cities: string[]
  // months (1 to 12) when it is at its best
  best: number[]
  days: number
  timezone: string
  region: 'japan' | 'beyond'
}

export const DREAMS: Dream[] = [
  { id: 'hokkaido', emoji: '❄️', name: 'Hokkaido', blurb: 'Powder snow, crab, soup curry and endless empty roads.', cities: ['Sapporo', 'Niseko', 'Otaru', 'Hakodate', 'Furano', 'Asahikawa'], best: [1, 2, 7], days: 8, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'kyushu', emoji: '🌋', name: 'Kyushu', blurb: 'Volcanoes, steaming onsen towns and the best ramen in Japan.', cities: ['Fukuoka', 'Kumamoto', 'Beppu', 'Nagasaki', 'Kagoshima', 'Yufuin'], best: [3, 4, 10, 11], days: 8, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'okinawa', emoji: '🏝️', name: 'Okinawa', blurb: 'Beaches, island hopping and a whole other pace of life.', cities: ['Naha', 'Ishigaki', 'Miyako', 'Okinawa'], best: [4, 5, 10], days: 6, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'shikoku', emoji: '⛩️', name: 'Shikoku', blurb: 'Pilgrim temples, vine bridges, hidden gorges and sanuki udon.', cities: ['Matsuyama', 'Takamatsu', 'Kochi', 'Tokushima'], best: [4, 10, 11], days: 7, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'tohoku', emoji: '🍁', name: 'Tohoku', blurb: 'Autumn colour, snow monsters and the quiet side of Japan.', cities: ['Sendai', 'Aomori', 'Morioka', 'Hirosaki', 'Akita', 'Yamagata'], best: [2, 10], days: 8, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'alps', emoji: '🏔️', name: 'Kanazawa and the Alps', blurb: 'Samurai streets, Shirakawa-go farmhouses and mountain hot springs.', cities: ['Kanazawa', 'Takayama', 'Matsumoto', 'Nagano', 'Shirakawa-go'], best: [4, 10, 11], days: 7, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'setouchi', emoji: '🎨', name: 'Hiroshima and the Inland Sea', blurb: 'Art islands, Miyajima at dusk and cycling across the sea.', cities: ['Hiroshima', 'Miyajima', 'Naoshima', 'Onomichi', 'Okayama'], best: [3, 4, 10, 11], days: 6, timezone: 'Asia/Tokyo', region: 'japan' },
  { id: 'seoul', emoji: '🇰🇷', name: 'Seoul and Busan', blurb: 'Street food, palaces, beach city and a train between them.', cities: ['Seoul', 'Busan'], best: [4, 5, 10], days: 8, timezone: 'Asia/Seoul', region: 'beyond' },
  { id: 'taipei', emoji: '🧋', name: 'Taiwan', blurb: 'Night markets, mountain tea towns and a very good bullet train.', cities: ['Taipei', 'Taichung', 'Tainan', 'Kaohsiung', 'Jiufen'], best: [10, 11, 3, 4], days: 7, timezone: 'Asia/Taipei', region: 'beyond' },
  { id: 'vietnam', emoji: '🛵', name: 'Vietnam, top to bottom', blurb: 'Hanoi to Hoi An to Saigon, with a lot of noodles in between.', cities: ['Hanoi', 'Hue', 'Hoi An', 'Da Nang', 'Ho Chi Minh City', 'Saigon'], best: [2, 3, 4], days: 12, timezone: 'Asia/Ho_Chi_Minh', region: 'beyond' },
  { id: 'nz', emoji: '🏞️', name: 'New Zealand South Island', blurb: 'Road trip through fiords, glaciers and Queenstown.', cities: ['Queenstown', 'Christchurch', 'Wanaka', 'Milford Sound', 'Dunedin'], best: [12, 1, 2, 3], days: 10, timezone: 'Pacific/Auckland', region: 'beyond' },
  { id: 'hk', emoji: '🌃', name: 'Hong Kong and Macau', blurb: 'Dim sum, neon, ferries and hikes with skyline views.', cities: ['Hong Kong', 'Macau'], best: [10, 11, 12], days: 5, timezone: 'Asia/Hong_Kong', region: 'beyond' },
]

// The first mid-month date in one of the best months that is at least a month away.
export function nextWindow(best: number[], today: string): string {
  const [y, m] = today.split('-').map(Number)
  const earliest = addDays(today, 30)
  for (let i = 1; i <= 24; i++) {
    const month = ((m - 1 + i) % 12) + 1
    const year = y + Math.floor((m - 1 + i) / 12)
    const d = `${year}-${String(month).padStart(2, '0')}-10`
    if (best.includes(month) && d >= earliest) return d
  }
  return earliest
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const bestMonths = (best: number[]) => [...best].sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ')

export const visited = (d: Dream, cities: string[]) => {
  const been = new Set(cities.map((c) => c.toLowerCase()))
  return d.cities.some((c) => been.has(c.toLowerCase()))
}
