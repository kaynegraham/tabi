// A daily fortune, the same all day for the same person, like a shrine slip.
const FORTUNES: { jp: string; en: string; luck: number; blurb: string }[] = [
  { jp: '大吉', en: 'Great blessing', luck: 5, blurb: 'Everything lines up today. Take the detour, say yes to the weird menu.' },
  { jp: '中吉', en: 'Middle blessing', luck: 4, blurb: 'A good day for a long walk and a good meal.' },
  { jp: '小吉', en: 'Small blessing', luck: 3, blurb: 'Small wins add up. Notice them.' },
  { jp: '吉', en: 'Blessing', luck: 3, blurb: 'Steady and pleasant. Keep your pace.' },
  { jp: '末吉', en: 'Future blessing', luck: 2, blurb: 'Slow start, strong finish. Evening plans look best.' },
  { jp: '凶', en: 'Bad luck', luck: 1, blurb: 'Tie the slip to the branch at a shrine and leave the bad luck behind. Then get ramen.' },
]
const ITEMS = ['a vending machine coffee', 'a pocket tissue pack', 'a coin purse', 'comfortable shoes', 'a Suica card', 'an umbrella', 'a small notebook', 'a convenience store onigiri', 'a power bank']
const LINES = ['Yamanote Line', 'Ginza Line', 'Chuo Line', 'Tokaido Shinkansen', 'Odakyu Romancecar', 'Marunouchi Line', 'Keihin-Tohoku Line']

const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)

export function omikuji(seed: string, day: string) {
  const h = hash(`${seed}:${day}`)
  // weighted so great luck is rarer than the middle
  const pool = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4, 5]
  const f = FORTUNES[pool[h % pool.length]]
  return { ...f, item: ITEMS[(h >> 3) % ITEMS.length], line: LINES[(h >> 6) % LINES.length], number: (h >> 9) % 9 + 1 }
}

export function greeting(hour: number) {
  if (hour >= 5 && hour < 10) return { jp: 'おはよう', romaji: 'Ohayō', en: 'Good morning' }
  if (hour >= 10 && hour < 17) return { jp: 'こんにちは', romaji: 'Konnichiwa', en: 'Hello' }
  if (hour >= 17 && hour < 22) return { jp: 'こんばんは', romaji: 'Konbanwa', en: 'Good evening' }
  return { jp: 'おやすみなさい', romaji: 'Oyasumi nasai', en: 'Good night' }
}
