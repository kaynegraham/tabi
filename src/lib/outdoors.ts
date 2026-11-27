import type { Idea } from '../types'

// Words in a name that mean you will be inside, however the place was categorised.
const INDOOR = /\b(cafe|café|coffee|kissa|lounge|museum|gallery|aquarium|mall|arcade|game|karaoke|restaurant|ramen|sushi|izakaya|yakiniku|tonkatsu|udon|soba|curry|bakery|diner|bar|pub|spa|sento|onsen|shop|store|department|depot|building|hall|heritage|collection|theat(?:er|re)|cinema|library|station|teamlab|planetarium|bowling|bic camera|yodobashi|don quijote|donki|daiso|uniqlo|hotel|hostel|tour|workshop|class|show)\b/i
// Words that mean you will be out in it.
const OUTDOOR = /\b(park|gardens?|shrine|temple|castle|bridge|trail|hike|hiking|mountain|mt|beach|lake|waterfall|viewpoint|torii|island|bay|riverside|river|forest|zoo|alley|yokocho|skytree|crossing)\b/i
// "4F", "B1F", "4階": a unit in a building
const FLOOR = /\b(?:B?\d{1,2}\s?F|\d{1,2}階)\b/i

// Best guess at whether a plan is outdoors, so a rainy forecast only warns about the ones it matters for.
export function isOutdoors(i: Pick<Idea, 'title' | 'category' | 'placeName' | 'notes'>) {
  if (/open[- ]air/i.test(i.title)) return true
  if (INDOOR.test(i.title)) return false
  if (i.category === 'hike') return true
  if (OUTDOOR.test(i.title)) return true
  if (FLOOR.test(i.placeName ?? '')) return false
  // car meets and parking areas happen in the open
  return i.category === 'sight' || i.category === 'cars'
}
