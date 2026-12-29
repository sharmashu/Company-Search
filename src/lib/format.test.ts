import { describe, expect, it } from 'vitest'
import { formatCapital, formatDate, formatRupees } from './format'

describe('Indian number format', () => {
  it.each([
    [14_200_000, '₹1.42 Cr'],
    [1_500_000, '₹15.00 L'],
    [10_000_000, '₹1.00 Cr'],
    [9_999_999, '₹1.00 Cr'],
    [100_000, '₹1.00 L'],
    [50_000, '₹50,000'],
    [0, '₹0'],
  ])('%i → %s', (amount, expected) => {
    expect(formatCapital(amount)).toBe(expected)
  })

  it('groups full amounts in lakhs and crores', () => {
    expect(formatRupees(14_200_000)).toBe('₹1,42,00,000')
  })
})

it('formats dates without shifting the day', () => {
  expect(formatDate('2023-07-22')).toBe('22 Jul 2023')
  expect(formatDate('1985-01-05')).toBe('5 Jan 1985')
})
