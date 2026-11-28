import type { Photo } from '../types'

// The one to keep from a group of the same shot: a hearted one, otherwise the one added first
const keeper = (list: Photo[]) => [...list].sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.createdAt - b.createdAt)[0]

export interface Cleanup {
  // the same file added twice: same moment, size and dimensions
  exact: { keep: Photo; extras: Photo[] }[]
  // shots seconds apart, probably a burst of the same thing
  bursts: { keep: Photo; extras: Photo[] }[]
}

export function findCleanup(photos: Photo[]): Cleanup {
  const still = photos.filter((p) => !p.video)
  const by = new Map<string, Photo[]>()
  for (const p of still) {
    const k = `${p.takenAt}|${p.bytes}|${p.w}x${p.h}`
    by.set(k, [...(by.get(k) ?? []), p])
  }
  const exact = [...by.values()].filter((g) => g.length > 1).map((g) => ({ keep: keeper(g), extras: g.filter((p) => p !== keeper(g)) }))
  const gone = new Set(exact.flatMap((g) => g.extras.map((p) => p.id)))

  const rest = still.filter((p) => !gone.has(p.id) && !p.undated).sort((a, b) => a.takenAt - b.takenAt)
  const bursts: Cleanup['bursts'] = []
  let run: Photo[] = []
  const flush = () => {
    if (run.length >= 3) bursts.push({ keep: keeper(run), extras: run.filter((p) => p !== keeper(run)) })
    run = []
  }
  for (const p of rest) {
    if (run.length && p.takenAt - run[run.length - 1].takenAt > 4000) flush()
    run.push(p)
  }
  flush()
  return { exact, bursts }
}
