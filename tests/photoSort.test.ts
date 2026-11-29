import { describe, expect, it } from 'vitest'
import { categoryFor } from '../src/lib/photoSort'

const one = (categoryName: string, index = 800, score = 0.6) => categoryFor([{ index, categoryName, score }])

describe('categoryFor', () => {
  it('maps ImageNet labels onto Tabi categories', () => {
    expect(one('sports car').category).toBe('Cars')
    expect(one('bullet train').category).toBe('Transport')
    expect(one('cheeseburger').category).toBe('Food')
    expect(one('stupa').category).toBe('Sights')
    expect(one('menu').category).toBe('Signs & menus')
    expect(one('four-poster').category).toBe('Hotel')
    expect(one('golden retriever', 207).category).toBe('Nature')
  })
  it('matches whole words only', () => {
    expect(one('cab').category).toBe('Cars')
    expect(one('head cabbage').category).toBe('Food')
  })
  it('says Other when it is not sure', () => {
    expect(one('pizza', 800, 0.1).category).toBe('Other')
    expect(one('something unusual').category).toBe('Other')
  })
})
