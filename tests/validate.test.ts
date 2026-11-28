import { describe, expect, it } from 'vitest'
import { checkArrival, checkTripDates, clean, normalizeUrl, parseAmount, parseTime } from '../src/lib/validate'

describe('parseAmount', () => {
  it('reads the ways people type money', () => {
    expect(parseAmount('12')).toBe(12)
    expect(parseAmount('12,50')).toBe(12.5)
    expect(parseAmount('12.50')).toBe(12.5)
    expect(parseAmount('1,000')).toBe(1000)
    expect(parseAmount('1,000.50')).toBe(1000.5)
    expect(parseAmount('1.000,50')).toBe(1000.5)
    expect(parseAmount('1.000.000')).toBe(1000000)
    expect(parseAmount('¥5000')).toBe(5000)
    expect(parseAmount('$ 20')).toBe(20)
    expect(parseAmount('20 AUD')).toBe(20)
  })

  it('refuses blanks, negatives, zero, words and silly amounts', () => {
    for (const bad of ['', '   ', '-5', '0', 'abc', '12abc34', '1e12', 'Infinity', '5000000000']) expect(parseAmount(bad)).toBeNull()
  })
})

describe('checkTripDates', () => {
  const today = '2026-11-28'
  it('accepts a normal trip, a one-day trip and a year-long trip', () => {
    expect(checkTripDates('2027-04-09', '2027-04-15', today)).toBe('')
    expect(checkTripDates('2027-04-09', '2027-04-09', today)).toBe('')
    expect(checkTripDates('2027-01-01', '2027-12-31', today)).toBe('')
  })
  it('explains what is wrong', () => {
    expect(checkTripDates('2027-04-15', '2027-04-09', today)).toMatch(/ends before/)
    expect(checkTripDates('2027-01-01', '2028-06-01', today)).toMatch(/up to 366/)
    expect(checkTripDates('2020-01-01', '2020-01-05', today)).toMatch(/more than a year ago/)
    expect(checkTripDates('2040-01-01', '2040-01-05', today)).toMatch(/ten years/)
    expect(checkTripDates('2027-02-30', '2027-03-02', today)).toMatch(/look right/)
    expect(checkTripDates('', '2027-03-02', today)).toMatch(/Pick/)
  })
})

describe('checkArrival', () => {
  it('flags arriving before leaving', () => {
    expect(checkArrival('2027-04-09', '10:00', '', '12:00')).toBe('')
    expect(checkArrival('2027-04-09', '22:00', '2027-04-10', '06:00')).toBe('')
    expect(checkArrival('2027-04-09', '22:00', '', '06:00')).toMatch(/next day/)
    expect(checkArrival('2027-04-09', '10:00', '2027-04-08', '12:00')).toMatch(/before it leaves/)
  })
})

describe('the small ones', () => {
  it('normalizeUrl keeps web links only', () => {
    expect(normalizeUrl('example.com/menu')).toBe('https://example.com/menu')
    expect(normalizeUrl('http://example.com')).toBe('http://example.com')
    expect(normalizeUrl('')).toBe('')
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('not a link')).toBeNull()
  })
  it('parseTime understands loose times', () => {
    expect(parseTime('9:05')).toBe('09:05')
    expect(parseTime('930')).toBe('09:30')
    expect(parseTime('21.30')).toBe('21:30')
    expect(parseTime('9pm')).toBe('21:00')
    expect(parseTime('12am')).toBe('00:00')
    expect(parseTime('25:00')).toBeNull()
    expect(parseTime('soon')).toBeNull()
  })
  it('clean trims and caps', () => {
    expect(clean('  Tokyo   trip  ', 200)).toBe('Tokyo trip')
    expect(clean('abcdef', 3)).toBe('abc')
  })
})
