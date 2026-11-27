import { lazy } from 'react'
import type { DestinationPack } from '../types'
import { greeting } from './omikuji'
import { PHRASES } from './phrases'
import { ETIQUETTE_TIPS, LANDING_TIPS, STARTER_TIPS } from './tips'
import { JAPAN_PACKING } from './packing'
import { TRANSPORT_TIPS } from './transport'

const japan: DestinationPack = {
  country: 'JP',
  handyTitle: 'Japan toolkit',
  handyBlurb: 'Live quakes, sunset times, tax-free shopping and the nearest konbini.',
  handySections: [lazy(() => import('./Quakes')), lazy(() => import('./TaxFree'))],
  nearby: [
    { label: '7-Eleven (ATM)', icon: '🏧', q: '7-Eleven', tag: 'shop:convenience' },
    { label: 'Lawson', icon: '🏪', q: 'Lawson', tag: 'shop:convenience' },
    { label: 'FamilyMart', icon: '🏪', q: 'FamilyMart', tag: 'shop:convenience' },
    { label: 'Don Quijote', icon: '🛍️', q: 'Don Quijote', tag: 'shop' },
    { label: 'Drugstore', icon: '💊', q: 'Matsumoto Kiyoshi', tag: 'shop,amenity:pharmacy' },
    { label: 'Daiso', icon: '🧺', q: 'Daiso', tag: 'shop' },
    { label: 'Supermarket', icon: '🛒', q: 'supermarket', tag: 'shop:supermarket' },
    { label: 'Onsen', icon: '♨️', q: 'onsen', tag: '' },
  ],
  placeCard: { label: 'Show in Japanese', short: '日本語', Card: lazy(() => import('./JapaneseCard')) },
  greeting: (hour) => {
    const g = greeting(hour)
    return { text: g.jp, reading: g.romaji, meaning: g.en }
  },
  todayButton: { label: '🎴 Omikuji', Sheet: lazy(() => import('./OmikujiSheet')) },
  todayAlert: lazy(() => import('./QuakeAlert')),
  phrases: { language: 'Japanese', speech: 'ja-JP', groups: PHRASES },
  tipPacks: [
    { id: 'jp-all', emoji: '🗾', title: 'Japan starter pack', blurb: 'Money, food, getting around, etiquette and landing.', tips: [...LANDING_TIPS, ...STARTER_TIPS, ...ETIQUETTE_TIPS] },
    { id: 'jp-landing', emoji: '🛬', title: 'Just landed', blurb: 'Haneda at 8am: immigration, getting connected, getting to the city, bags.', tips: LANDING_TIPS, unless: { category: 'Just landed', atLeast: 1 } },
    { id: 'jp-etiquette', emoji: '🙇', title: 'Etiquette', blurb: 'Trains, onsen, shrines, chopsticks, no tipping and more.', tips: ETIQUETTE_TIPS, unless: { category: 'Etiquette', atLeast: 3 } },
  ],
  packing: JAPAN_PACKING,
  transportTips: TRANSPORT_TIPS,
  aiHints: 'Text is often Japanese. Receipts use the yen sign or 円 and have no decimals. Convert Japanese era years to normal dates.',
}

export default japan
