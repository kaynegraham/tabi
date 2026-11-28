// Wipes and recreates the example trips that demo guests can browse. Every name here is made up; the places are real.
//
//   npm run seed:demo -- --project <project-id>
//
// Needs FIREBASE_SERVICE_ACCOUNT (JSON, or FIREBASE_SERVICE_ACCOUNT_FILE pointing at the file) for the demo project.
// --project must match the service account, so a demo can never be seeded into the wrong project by accident.
// With FIRESTORE_EMULATOR_HOST set it seeds the emulator instead and needs no service account.
// Dates are relative to today, so the Japan trip is always on day 4 and the other two are upcoming and just finished.
import { readFileSync } from 'node:fs'
import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

const emulator = process.env.FIRESTORE_EMULATOR_HOST
const raw = process.env.FIREBASE_SERVICE_ACCOUNT || (process.env.FIREBASE_SERVICE_ACCOUNT_FILE && readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_FILE, 'utf8'))
const account = raw ? JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) : null
const project = arg('project')

if (!emulator) {
  if (!account) throw new Error('Set FIREBASE_SERVICE_ACCOUNT for the demo project')
  if (!project || project !== account.project_id) {
    throw new Error(`Pass --project ${account.project_id} to confirm this is the demo project. It must match the service account.`)
  }
}

initializeApp(account ? { credential: cert(account), projectId: account.project_id } : { projectId: project ?? 'demo-tabi' })
const db = getFirestore()

const day = (n) => {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const people = [
  { id: 'demo-mia', name: 'Mia' },
  { id: 'demo-jordan', name: 'Jordan' },
  { id: 'demo-priya', name: 'Priya' },
]
const [mia, jordan, priya] = people
const now = Date.now()

// [title, city, category, priority, day offset or null, time, lat, lon, notes]
const japan = {
  id: 'demo-japan',
  trip: { name: '10 days in Japan', start: -3, days: 10, timezone: 'Asia/Tokyo', country: 'JP', currency: 'JPY', rate: 97, budgetAud: 6000 },
  members: people,
  stops: [
    ['Tokyo', 0, 3, 'Somewhere near Shinjuku Station'],
    ['Kyoto', 4, 6, 'Walking distance to Kyoto Station'],
    ['Osaka', 7, 9, 'Namba, close to Dotonbori'],
  ],
  ideas: [
    ['Senso-ji', 'Tokyo', 'sight', 'must', 0, '09:00', 35.7148, 139.7967, 'Go early before the tour groups. Nakamise street snacks on the way in.'],
    ['Tokyo Skytree', 'Tokyo', 'sight', 'keen', 0, '17:00', 35.7101, 139.8107, 'Sunset slot books out, grab tickets the day before.'],
    ['Meiji Jingu', 'Tokyo', 'sight', 'must', 1, '09:30', 35.6764, 139.6993, null],
    ['Takeshita Street', 'Tokyo', 'shopping', 'keen', 1, '11:30', 35.6717, 139.7037, null],
    ['Shibuya Crossing', 'Tokyo', 'sight', 'must', 1, '18:00', 35.6595, 139.7005, 'Watch from the Starbucks or Shibuya Sky.'],
    ['Ichiran Shibuya', 'Tokyo', 'food', 'must', 1, '19:30', 35.6612, 139.7018, null],
    ['teamLab Planets', 'Tokyo', 'sight', 'must', 2, '10:00', 35.6491, 139.7898, 'Wear shorts, you wade through water.'],
    ['Toyosu Fish Market', 'Tokyo', 'food', 'keen', 2, '07:00', 35.6455, 139.7846, null],
    ['Golden Gai', 'Tokyo', 'nightlife', 'keen', 2, '21:00', 35.6938, 139.7046, 'Tiny bars, some charge a seat fee.'],
    ['Akihabara', 'Tokyo', 'shopping', 'maybe', 3, '13:00', 35.6984, 139.7731, null],
    ['Daikoku Futo PA car meet', 'Tokyo', 'cars', 'keen', 3, '21:30', 35.4627, 139.6742, 'Friday night is busiest. Needs a car or a tour.'],
    ['Fushimi Inari Taisha', 'Kyoto', 'sight', 'must', 4, '07:30', 34.9671, 135.7727, 'Start early and walk past the first crowded section.'],
    ['Nishiki Market', 'Kyoto', 'food', 'must', 4, '12:00', 35.005, 135.7649, null],
    ['Gion at dusk', 'Kyoto', 'sight', 'keen', 4, '18:00', 35.0037, 135.7788, null],
    ['Arashiyama Bamboo Grove', 'Kyoto', 'sight', 'must', 5, '08:00', 35.017, 135.6713, null],
    ['Kinkaku-ji', 'Kyoto', 'sight', 'keen', 5, '14:00', 35.0394, 135.7292, null],
    ['Kiyomizu-dera', 'Kyoto', 'sight', 'must', 6, '09:00', 34.9949, 135.785, null],
    ['Nara day trip: Todai-ji and the deer', 'Nara', 'sight', 'keen', 6, '13:00', 34.689, 135.8398, 'Half hour from Kyoto on the Kintetsu line.'],
    ['Dotonbori', 'Osaka', 'food', 'must', 7, '19:00', 34.6687, 135.5013, 'Takoyaki, okonomiyaki, kushikatsu. Pace yourself.'],
    ['Osaka Castle', 'Osaka', 'sight', 'keen', 8, '10:00', 34.6873, 135.5262, null],
    ['Shinsekai and Tsutenkaku', 'Osaka', 'food', 'maybe', 8, '17:00', 34.6525, 135.5063, null],
    ['Universal Studios Japan', 'Osaka', 'other', 'maybe', null, null, 34.6654, 135.4323, 'Only if we get Express passes.'],
    ['Kuromon Market', 'Osaka', 'food', 'keen', 9, '10:00', 34.6654, 135.5066, null],
    ['Hakone onsen day trip', 'Hakone', 'onsen', 'maybe', null, null, 35.2324, 139.1069, 'Could swap for a Tokyo day if the weather is bad.'],
    ['Mount Takao hike', 'Tokyo', 'hike', 'maybe', null, null, 35.6251, 139.2436, null],
    ['Omoide Yokocho', 'Tokyo', 'food', 'keen', null, null, 35.6931, 139.6995, null],
    ['Pokemon Center Mega Tokyo', 'Tokyo', 'shopping', 'maybe', null, null, 35.7289, 139.7193, null],
    ['Philosopher\'s Path', 'Kyoto', 'hike', 'keen', null, null, 35.0263, 135.7944, null],
  ],
  trains: [
    [3, '23:00', 'Shinjuku', 'Daikoku Futo PA', 'taxi', null, 'Split a taxi, around 40 minutes.'],
    [4, '06:30', 'Tokyo', 'Kyoto', 'train', 'Tokaido Shinkansen (Nozomi)', 'About 2 hours 15. Sit on the right for Mount Fuji.'],
    [6, '12:30', 'Kyoto', 'Nara', 'train', 'Kintetsu Kyoto Line', null],
    [7, '10:00', 'Kyoto', 'Osaka', 'train', 'JR Special Rapid', 'Under 30 minutes.'],
  ],
  expenses: [
    ['Suica top ups', 6000, 'JPY', 0, mia.id, 'transport'],
    ['Ichiran ramen x3', 3900, 'JPY', 1, jordan.id, 'food'],
    ['teamLab tickets', 11400, 'JPY', 2, priya.id, 'fun'],
    ['Golden Gai round', 4500, 'JPY', 2, jordan.id, 'food'],
    ['Pocket wifi', 95, 'AUD', -10, mia.id, 'other'],
  ],
  packing: [
    ['Passport', 'Documents', [mia.id, jordan.id, priya.id]],
    ['Visit Japan Web QR code', 'Documents', [mia.id, priya.id]],
    ['Travel insurance details', 'Documents', [mia.id]],
    ['Coin purse for yen', 'Money', [jordan.id]],
    ['Comfortable walking shoes', 'Clothes', [mia.id, jordan.id, priya.id]],
    ['Portable charger', 'Tech', [priya.id]],
    ['Power adapter (Type A)', 'Tech', []],
    ['Small towel for onsen', 'Other', []],
  ],
  tips: [
    ['Carry cash', 'Plenty of smaller restaurants and shrines are cash only. 7-Eleven ATMs take foreign cards.', 'Money'],
    ['Quiet on trains', 'Phone calls on trains are a no. Keep backpacks on your front in peak hour.', 'Etiquette'],
    ['Rubbish bins are rare', 'Carry a small bag for rubbish. Bins are usually next to vending machines and in konbini.', 'Etiquette'],
  ],
  phrases: [
    ['eating', 'Can I have the bill please?', 'お会計お願いします', 'okaikei onegaishimasu'],
    ['eating', 'No meat please', '肉なしでお願いします', 'niku nashi de onegaishimasu'],
  ],
  journal: [
    [0, mia, 'Landed, found the hotel and somehow ended up at Senso-ji twice. Jet lag is real.', '😴'],
    [1, jordan, 'Shibuya Crossing lived up to the hype. Ichiran was worth the queue.', '🍜'],
    [2, priya, 'teamLab was unreal. Golden Gai bar fit about six people, we were three of them.', '✨'],
  ],
  dayNotes: { [day(-1)]: 'Rain forecast in the afternoon. Museums as a backup.' },
}

const wa = {
  id: 'demo-wa-road-trip',
  trip: { name: 'Perth to Margaret River', start: 21, days: 5, timezone: 'Australia/Perth', country: 'AU', currency: 'AUD', rate: 1, budgetAud: 1500 },
  members: [mia, priya],
  stops: [
    ['Perth', 0, 0, 'Leaving from the city'],
    ['Busselton', 1, 1, 'Somewhere near the jetty'],
    ['Margaret River', 2, 3, 'Cabin in the forest'],
    ['Perth', 4, 4, 'Home'],
  ],
  ideas: [
    ['Kings Park', 'Perth', 'sight', 'keen', 0, '08:00', -31.9617, 115.8318, 'Sunrise over the city before we head off.'],
    ['Mandurah foreshore', 'Mandurah', 'food', 'maybe', 0, '12:00', -32.5293, 115.7205, 'Fish and chips stop.'],
    ['Busselton Jetty', 'Busselton', 'sight', 'must', 1, '10:00', -33.6427, 115.3446, 'Underwater observatory at the end.'],
    ['Meelup Beach', 'Dunsborough', 'sight', 'keen', 1, '15:00', -33.5743, 115.0844, null],
    ['Cape Naturaliste Lighthouse', 'Dunsborough', 'hike', 'keen', 2, '09:00', -33.5372, 115.0193, null],
    ['Leeuwin Estate', 'Margaret River', 'food', 'must', 2, '13:00', -34.0153, 115.0607, 'Book a lunch table.'],
    ['Lake Cave', 'Margaret River', 'sight', 'keen', 3, '10:00', -34.0978, 115.0226, null],
    ['Surfers Point', 'Margaret River', 'sight', 'maybe', 3, '17:00', -33.9765, 114.9844, null],
    ['Cape Leeuwin Lighthouse', 'Augusta', 'sight', 'maybe', null, null, -34.3752, 115.1361, 'Where two oceans meet.'],
    ['Margaret River Chocolate Company', 'Margaret River', 'food', 'keen', null, null, -33.8352, 115.0638, null],
    ['Boranup Karri Forest drive', 'Margaret River', 'hike', 'keen', null, null, -34.1495, 115.0464, null],
  ],
  trains: [
    [0, '07:00', 'Perth', 'Busselton', 'other', 'Drive, about 2.5 hours', 'Stop at Mandurah.'],
    [4, '10:00', 'Margaret River', 'Perth', 'other', 'Drive, about 3 hours', null],
  ],
  expenses: [],
  packing: [
    ['Driver\'s licence', 'Documents', []],
    ['Esky', 'Other', []],
    ['Swimmers', 'Clothes', []],
  ],
  tips: [['Watch for kangaroos', 'Avoid driving the forest roads at dusk and dawn.', 'Safety']],
  phrases: [],
  journal: [],
  dayNotes: {},
}

const sg = {
  id: 'demo-singapore',
  trip: { name: 'Singapore long weekend', start: -20, days: 3, timezone: 'Asia/Singapore', country: 'SG', currency: 'SGD', rate: 0.88, budgetAud: 1200 },
  members: [jordan, priya],
  stops: [['Singapore', 0, 2, 'Near Clarke Quay']],
  ideas: [
    ['Gardens by the Bay', 'Singapore', 'sight', 'must', 0, '19:45', 1.2816, 103.8636, 'Light show at 7:45 and 8:45.'],
    ['Lau Pa Sat', 'Singapore', 'food', 'must', 0, '21:00', 1.2806, 103.8504, 'Satay Street opens in the evening.'],
    ['Maxwell Food Centre', 'Singapore', 'food', 'must', 1, '12:00', 1.2804, 103.8448, 'Chicken rice.'],
    ['Chinatown Heritage Centre', 'Singapore', 'sight', 'keen', 1, '14:00', 1.2834, 103.8443, null],
    ['Marina Bay Sands SkyPark', 'Singapore', 'sight', 'keen', 1, '18:30', 1.2834, 103.8607, null],
    ['Haji Lane', 'Singapore', 'shopping', 'keen', 2, '10:00', 1.3006, 103.8589, null],
    ['Sentosa', 'Singapore', 'other', 'maybe', null, null, 1.2494, 103.8303, null],
  ].map((i) => ({ i, done: i[4] !== null })),
  trains: [],
  expenses: [
    ['Hawker dinner', 34, 'SGD', 0, jordan.id, 'food'],
    ['SkyPark tickets', 64, 'SGD', 1, priya.id, 'fun'],
    ['Airport train', 12, 'AUD', -1, priya.id, 'transport'],
  ],
  packing: [],
  tips: [],
  phrases: [],
  journal: [[2, jordan, 'Three days, eleven hawker meals. No regrets.', '🍢']],
  dayNotes: {},
}
sg.ideas = sg.ideas.map(({ i }) => i)

async function wipe() {
  const old = await db.collection('trips').where('demo', '==', true).get()
  for (const d of old.docs) await db.recursiveDelete(d.ref)
  return old.size
}

async function seed(t) {
  const start = day(t.trip.start)
  const end = day(t.trip.start + t.trip.days - 1)
  const ref = db.collection('trips').doc(t.id)
  const batch = db.batch()
  batch.set(ref, {
    name: t.trip.name,
    startDate: start,
    endDate: end,
    timezone: t.trip.timezone,
    country: t.trip.country,
    currency: t.trip.currency,
    homeCurrency: 'AUD',
    ownerId: t.members[0].id,
    memberIds: t.members.map((m) => m.id),
    inviteCode: `demo-${t.id}`,
    budgetAud: t.trip.budgetAud,
    dayNotes: t.dayNotes,
    demo: true,
  })
  for (const m of t.members) batch.set(ref.collection('members').doc(m.id), { name: m.name, saved: true })
  t.stops.forEach(([city, from, to, accommodation], n) =>
    batch.set(ref.collection('stops').doc(`s${n}`), { city, startDate: day(t.trip.start + from), endDate: day(t.trip.start + to), accommodation }),
  )
  const perDay = {}
  t.ideas.forEach(([title, city, category, priority, d, time, lat, lon, notes], n) => {
    const by = t.members[n % t.members.length]
    const scheduledDay = d === null ? null : day(t.trip.start + d)
    const votes = Object.fromEntries(t.members.filter((_, k) => (n + k) % 3 !== 0).map((m) => [m.id, priority === 'maybe' && m !== by ? -1 : 1]))
    batch.set(ref.collection('ideas').doc(`i${n}`), {
      title,
      city,
      category,
      priority,
      addedBy: by.id,
      addedByName: by.name,
      createdAt: now - (t.ideas.length - n) * 3_600_000,
      scheduledDay,
      scheduledTime: time,
      order: scheduledDay ? (perDay[scheduledDay] = (perDay[scheduledDay] ?? -1) + 1) : n,
      done: scheduledDay !== null && scheduledDay < day(0),
      lat,
      lon,
      votes,
      ...(notes ? { notes } : {}),
    })
  })
  t.trains.forEach(([d, time, from, to, kind, line, notes], n) =>
    batch.set(ref.collection('trains').doc(`t${n}`), { kind, date: day(t.trip.start + d), time, from, to, ...(line ? { line } : {}), ...(notes ? { notes } : {}), createdAt: now }),
  )
  t.expenses.forEach(([title, amount, currency, d, paidBy, kind], n) =>
    batch.set(ref.collection('expenses').doc(`e${n}`), {
      title,
      amount,
      currency,
      rate: t.trip.rate,
      paidBy,
      split: t.members.map((m) => m.id),
      date: day(t.trip.start + d),
      kind,
      createdAt: now - n * 60_000,
    }),
  )
  t.packing.forEach(([text, group, doneBy], n) => batch.set(ref.collection('packing').doc(`p${n}`), { text, group, doneBy, createdAt: now + n }))
  t.tips.forEach(([title, body, category], n) =>
    batch.set(ref.collection('tips').doc(`tip${n}`), { title, body, category, addedBy: t.members[0].id, addedByName: t.members[0].name, createdAt: now + n }),
  )
  t.phrases.forEach(([group, en, ja, romaji], n) => batch.set(ref.collection('phrases').doc(`ph${n}`), { group, en, ja, romaji }))
  t.journal.forEach(([d, who, text, mood]) => {
    const date = day(t.trip.start + d)
    batch.set(ref.collection('journal').doc(`${date}_${who.id}`), { day: date, authorId: who.id, authorName: who.name, text, mood, photos: [], createdAt: now })
  })
  await batch.commit()
}

const removed = await wipe()
for (const t of [japan, wa, sg]) await seed(t)
console.log(`Removed ${removed} old demo trips and created 3 in ${emulator ? 'the emulator' : account.project_id}.`)
