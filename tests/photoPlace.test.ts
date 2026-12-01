import { describe, expect, it } from 'vitest'
import { placeIssues, realGps } from '../src/lib/photoPlace'
import { lookDistance } from '../src/lib/photoSort'
import type { Photo } from '../src/types'

const photo = (id: string, lat?: number, lon?: number, extra: Partial<Photo> = {}) => ({ id, lat, lon, thumb: '', category: 'Photos', takenAt: 0, day: '2026-11-03', ...extra }) as Photo
const tokyo = { lat: 35.68, lon: 139.76 }

describe('photo locations', () => {
  it('treats 0, 0 as no location', () => {
    expect(realGps(0, 0)).toBe(false)
    expect(realGps(0.1, -0.2)).toBe(false)
    expect(realGps(35.68, 139.76)).toBe(true)
    expect(realGps(undefined, 1)).toBe(false)
  })

  it('flags photos far from the rest of the trip, and the camera-had-no-fix ones', () => {
    const photos = [photo('a', 35.7, 139.7), photo('b', 34.99, 135.77), photo('c', 6.5, 3.4), photo('d', undefined, undefined, { noFix: true }), photo('e', 6.5, 3.4, { placeChecked: true })]
    const issues = placeIssues(photos, [tokyo])
    expect(issues.map((i) => [i.photo.id, i.kind])).toEqual([
      ['c', 'far'],
      ['d', 'none'],
    ])
  })

  it('does not guess with nothing to compare against', () => {
    expect(placeIssues([photo('a', 6.5, 3.4)], [])).toEqual([])
  })
})

describe('lookDistance', () => {
  it('counts differing bits', () => {
    expect(lookDistance('ffff000000000000', 'ffff000000000000')).toBe(0)
    expect(lookDistance('ffff000000000000', 'fffe000000000000')).toBe(1)
    expect(lookDistance(undefined, 'ff')).toBe(64)
  })
})

describe('sortPatch', () => {
  const g = { category: 'Cars', score: 0.9, quality: 0.8, look: 'ff00ff00ff00ff00' }
  it('keeps albums named by camera or by hand, and fills in default ones', async () => {
    const { sortPatch } = await import('../src/lib/photoSubjects')
    expect(sortPatch(photo('a', 1, 1, { category: 'SONY ILCE-6700' }), g).category).toBeUndefined()
    expect(sortPatch(photo('b', 1, 1, { category: 'Cars', categoryByHand: true }), g).category).toBeUndefined()
    expect(sortPatch(photo('c', 1, 1, { category: 'Photos' }), g).category).toBe('Cars')
    expect(sortPatch(photo('d', 1, 1, { category: 'Food', autoSort: true }), g).category).toBe('Cars')
    expect(sortPatch(photo('a', 1, 1, { category: 'SONY ILCE-6700' }), g)).toMatchObject({ autoCategory: 'Cars', quality: 0.8 })
  })
})
