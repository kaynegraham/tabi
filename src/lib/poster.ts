import { bestOfSheet, shareImage } from './cards'
import { viewBlob } from './photoStore'
import type { Photo } from '../types'

// A poster of some photos, shared or downloaded.
export async function sharePoster(tripId: string, title: string, sub: string, picks: Photo[], filename: string) {
  const withSrc = await Promise.all(picks.map(async (p) => ({ src: await viewBlob(tripId, p), label: p.caption || p.place || p.city })))
  await shareImage(await bestOfSheet(title, sub, withSrc), `${filename.replace(/[^\w-]+/g, '-')}.jpg`, title)
}
