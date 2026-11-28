import type { StarterTip } from '../destinations/types'

export const TIP_CATEGORIES: { value: string; icon: string }[] = [
  { value: 'Just landed', icon: '🛬' },
  { value: 'Money', icon: '💴' },
  { value: 'Food & drink', icon: '🍜' },
  { value: 'Connectivity', icon: '📶' },
  { value: 'Transport', icon: '🚆' },
  { value: 'Etiquette', icon: '🙇' },
  { value: 'Health', icon: '💊' },
  { value: 'Shopping', icon: '🛍️' },
  { value: 'Cars', icon: '🏎️' },
  { value: 'Safety', icon: '🚨' },
  { value: 'Other', icon: '💡' },
]
export const tipIcon = (c: string) => TIP_CATEGORIES.find((x) => x.value === c)?.icon ?? '💡'

// A starting pack that suits any trip. Destination packs offer their own on top.
export const GENERAL_TIPS: StarterTip[] = [
  { category: 'Money', title: 'Tell your bank, carry two cards', body: 'Let your bank know where you are going and keep a second card somewhere separate in case one is blocked or lost.' },
  { category: 'Money', title: 'Pay in the local currency', body: 'When a card machine offers to charge you in your home currency, say no. The rate is almost always worse.' },
  { category: 'Connectivity', title: 'Get an eSIM before you fly', body: 'Install one before you leave so you have data the moment you land.' },
  { category: 'Connectivity', title: 'Download offline maps', body: 'Save the cities you are visiting in your maps app, and use Offline in Tabi to keep the trip map on your phone.' },
  { category: 'Health', title: 'Pack a small first aid kit', body: 'Painkillers, blister plasters, something for an upset stomach, and any prescriptions with a copy of the script.' },
  { category: 'Safety', title: 'Know the emergency number', body: 'Check the local emergency number on Handy info and save it in your phone before you go.' },
]
