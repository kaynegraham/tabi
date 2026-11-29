export type Category = 'food' | 'sight' | 'cars' | 'hike' | 'shopping' | 'nightlife' | 'onsen' | 'other'
export type Priority = 'must' | 'keen' | 'maybe'

export interface Trip {
  id: string
  name: string
  startDate: string
  endDate: string
  timezone: string
  ownerId: string
  memberIds: string[]
  inviteCode: string
  coverUrl?: string
  // destination country (ISO code), the currency spent there and the one the group thinks in at home
  country?: string
  // every country on the trip, main one first; `country` is always the first of these
  countries?: string[]
  currency?: string
  homeCurrency?: string
  // the budget, in the home currency (named before other currencies existed)
  budgetAud?: number
  shareToken?: string
  dayNotes?: Record<string, string>
  lastTrain?: string
}

export interface Idea {
  id: string
  title: string
  city: string
  category: Category
  placeName?: string
  mapsUrl?: string
  notes?: string
  link?: string
  priority: Priority
  addedBy: string
  addedByName: string
  createdAt: number
  scheduledDay: string | null
  scheduledTime?: string | null
  order: number
  done: boolean
  lat?: number
  lon?: number
  imageUrl?: string
  imageTried?: boolean
  votes?: Record<string, 1 | -1>
}

export interface Stop {
  id: string
  city: string
  startDate: string
  endDate: string
  accommodation?: string
  address?: string
  bookingRef?: string
  // HH:MM, when you can get into the room and when you have to be out
  checkIn?: string
  checkOut?: string
}

export interface Flight {
  id: string
  number: string
  // local date of departure, YYYY-MM-DD
  date: string
  fromIata?: string
  fromCity?: string
  fromTz?: string
  toIata?: string
  toCity?: string
  toTz?: string
  // local wall-clock time at each airport, YYYY-MM-DDTHH:MM
  depLocal?: string
  arrLocal?: string
  depRevised?: string
  arrRevised?: string
  depTerminal?: string
  depGate?: string
  arrTerminal?: string
  arrBaggage?: string
  airline?: string
  aircraft?: string
  status?: string
  checkedAt?: number
  bookingRef?: string
  notes?: string
}

export interface Member {
  id: string
  name: string
  // set once the person has opened the trip with a version that saves it
  saved?: boolean
  // a name someone in the trip gave them, which wins over their own
  nick?: string
  // where they last said they were, only when they chose to share it with the trip
  lat?: number
  lon?: number
  seenAt?: number
}

// ISO 4217 code, such as JPY or AUD
export type Currency = string
export type SpendKind = 'food' | 'transport' | 'stay' | 'shopping' | 'fun' | 'other'

export interface Expense {
  id: string
  title: string
  amount: number
  currency: Currency
  // local currency units per one home unit when it was logged
  rate: number
  paidBy: string
  split: string[]
  date: string
  kind: SpendKind
  createdAt: number
}

export interface Entry {
  id: string
  day: string
  authorId: string
  authorName: string
  text: string
  mood: string
  photos: string[]
  createdAt: number
}

export interface PackItem {
  id: string
  text: string
  group: string
  doneBy: string[]
  createdAt: number
}

export interface Photo {
  id: string
  // Small photos kept inside the database carry their image here. Photos in the R2 bucket have a key instead.
  src?: string
  thumb: string
  w: number
  h: number
  bytes: number
  // The original in the R2 bucket, and the viewable copy beside it (originals can be HEIC, RAW or huge)
  key?: string
  previewKey?: string
  // A video: previewKey is its poster frame, videoKey a copy every browser can play (made when the original is HEVC or another format browsers skip)
  video?: boolean
  duration?: number
  videoKey?: string
  name?: string
  category: string
  // set on the device by the photo sorter: what it guessed and how sure it was. categoryByHand means someone picked
  // the category themselves, so the sorter leaves it alone; autoSort means the photo is waiting to be sorted.
  autoCategory?: string
  autoScore?: number
  autoSort?: boolean
  categoryByHand?: boolean
  caption: string
  fav?: boolean
  // when it was taken, from the photo itself where possible
  takenAt: number
  day: string
  city: string
  lat?: number
  lon?: number
  locSource?: 'photo' | 'device' | 'idea'
  // someone looked at a location Tabi thought was wrong and kept it
  placeChecked?: boolean
  // not stored: the camera wrote a 0, 0 location, which the app treats as no location
  noFix?: boolean
  // set by the on-device sorter: how good the photo looks (0 to 1) and a tiny fingerprint for spotting near-duplicates
  quality?: number
  look?: string
  place?: string
  ideaId?: string
  camera?: string
  // The camera's date was wrong or missing, so the photo is shown without a date. takenAt and day are left as they were, so it can be undone.
  undated?: boolean
  uploaderId: string
  uploaderName: string
  createdAt: number
}

export interface Spot {
  id: string
  make: string
  model: string
  note: string
  rare: boolean
  thumb?: string
  takenAt: number
  day: string
  city: string
  lat?: number
  lon?: number
  uploaderId: string
  uploaderName: string
}

export interface Tip {
  id: string
  title: string
  body: string
  category: string
  link?: string
  addedBy: string
  addedByName: string
  createdAt: number
}

export type TransportKind = 'train' | 'bus' | 'ferry' | 'taxi' | 'other'

export interface Train {
  id: string
  kind?: TransportKind
  platform?: string
  fromLat?: number
  fromLon?: number
  toLat?: number
  toLon?: number
  date: string
  time: string
  from: string
  to: string
  line?: string
  arrive?: string
  seats?: string
  ref?: string
  notes?: string
  createdAt: number
}

// A phrase the group added, or an edit of a built-in one (builtin holds its original English).
export interface CustomPhrase {
  id: string
  group: string
  en: string
  ja: string
  romaji: string
  builtin?: string
  hidden?: boolean
}
