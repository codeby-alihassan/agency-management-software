import { describe, expect, it } from 'vitest'
import { money, moneyShort, parseAmount, splitByPct, toInput } from '../src/lib/money'

describe('parseAmount', () => {
  it('reads plain and grouped numbers as paisa', () => {
    expect(parseAmount('25000')).toBe(2_500_000)
    expect(parseAmount('25,000')).toBe(2_500_000)
    expect(parseAmount('1,25,000')).toBe(12_500_000)
    expect(parseAmount(' Rs 30,000 ')).toBe(3_000_000)
  })

  it('keeps paisa exact, without float drift', () => {
    expect(parseAmount('1250.5')).toBe(125_050)
    expect(parseAmount('0.1')).toBe(10)
    expect(parseAmount('19.99')).toBe(1_999)
  })

  it('understands k, lakh and crore', () => {
    expect(parseAmount('25k')).toBe(2_500_000)
    expect(parseAmount('2.5L')).toBe(25_000_000)
    expect(parseAmount('2.5 lakh')).toBe(25_000_000)
    expect(parseAmount('1.2cr')).toBe(1_200_000_000)
    expect(parseAmount('1.5m')).toBe(150_000_000)
  })

  it('rejects anything that is not an amount', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('-500')).toBeNull()
    expect(parseAmount('12.5.3')).toBeNull()
  })

  it('round-trips with toInput', () => {
    for (const v of [0, 1, 99, 100, 125_050, 2_500_000]) expect(parseAmount(toInput(v))).toBe(v)
  })
})

describe('splitByPct', () => {
  it('always adds up to the total exactly', () => {
    const cases: [number, number[]][] = [[2_250_000, [60, 40]], [100, [33.33, 33.33, 33.34]], [1, [50, 50]], [1_000_001, [1, 1, 1]], [999, [70, 20, 10]]]
    for (const [total, pcts] of cases) {
      const parts = splitByPct(total, pcts)
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total)
      expect(parts.every((p) => Number.isInteger(p) && p >= 0)).toBe(true)
    }
  })

  it('splits the example from the brief: 30,000 − 5,000 between two owners', () => {
    expect(splitByPct(parseAmount('25000')!, [50, 50])).toEqual([1_250_000, 1_250_000])
  })

  it('gives nothing when there is nothing to split', () => {
    expect(splitByPct(0, [50, 50])).toEqual([0, 0])
    expect(splitByPct(-500, [50, 50])).toEqual([0, 0])
    expect(splitByPct(1000, [0, 0])).toEqual([0, 0])
  })
})

describe('money', () => {
  it('formats in both number styles', () => {
    expect(money(12_500_000, { format: 'intl', currency: 'PKR' })).toBe('Rs 125,000')
    expect(money(12_500_000, { format: 'lakh', currency: 'PKR' })).toBe('Rs 1,25,000')
    expect(money(-50_050, { format: 'intl', currency: 'PKR' })).toBe('−Rs 500.50')
    expect(moneyShort(15_000_000, { format: 'lakh', currency: 'PKR' })).toBe('Rs 1.5L')
    expect(moneyShort(15_000_000, { format: 'intl', currency: 'PKR' })).toBe('Rs 150K')
  })
})
