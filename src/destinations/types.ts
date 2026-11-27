import type { ComponentType, LazyExoticComponent } from 'react'
import type { Coords } from '../lib/geo'

export interface StarterTip {
  title: string
  body: string
  category: string
  link?: string
}

export interface TipPack {
  id: string
  emoji: string
  title: string
  blurb: string
  tips: StarterTip[]
  // offered again later unless the trip already has this many tips in the category
  unless?: { category: string; atLeast: number }
}

export interface Phrase {
  en: string
  // the phrase in the local script, and how to say it
  ja: string
  romaji: string
}

export interface PhraseGroup {
  key: string
  label: string
  icon: string
  phrases: Phrase[]
}

export interface PhraseBook {
  language: string
  speech: string
  groups: PhraseGroup[]
}

export interface NearbyKind {
  label: string
  icon: string
  q: string
  tag: string
}

type Lazy<P> = LazyExoticComponent<ComponentType<P>>

// Everything a destination adds on top of the core app. Every field is optional: a pack only provides what it has.
export interface DestinationPack {
  country: string
  // Handy info gets this title and extra sections for the country
  handyTitle?: string
  handyBlurb?: string
  handySections?: Lazy<{ city: string; at: Coords | null }>[]
  nearby?: NearbyKind[]
  // a button on places and stays that shows the name and address in the local script
  placeCard?: { label: string; short: string; Card: Lazy<{ name: string; lat: number; lon: number; onClose: () => void }> }
  greeting?: (hour: number) => { text: string; reading: string; meaning: string }
  todayButton?: { label: string; Sheet: Lazy<{ uid: string; onClose: () => void }> }
  todayAlert?: Lazy<{ city: string }>
  phrases?: PhraseBook
  tipPacks?: TipPack[]
  packing?: { group: string; items: string[] }[]
  transportTips?: { title: string; text: string }[]
  // what Lens and the receipt reader should expect
  aiHints?: string
}
