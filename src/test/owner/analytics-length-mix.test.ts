import { describe, it, expect } from 'vitest'
import { normaliseLengthMix } from '@/lib/api/ownerAnalytics'

describe('normaliseLengthMix', () => {
  it('shows every bucket in order with zeros, from the server array', () => {
    const mix = normaliseLengthMix([{ bucket: 'multi-day', count: 2 }, { bucket: '3–6h', count: 5 }])
    expect(mix.map((b) => [b.key, b.label, b.count])).toEqual([
      ['<3h', 'Under 3 h', 0], ['3–6h', '3–6 h', 5], ['6–12h', '6–12 h', 0], ['12–24h', '12–24 h', 0], ['multi-day', 'Multi-day', 2],
    ])
  })

  it('accepts a hyphen for the dash and ignores rows without a bucket', () => {
    const mix = normaliseLengthMix([{ bucket: '6-12h', count: 3 }, { count: 9 }, null, 'x'])
    expect(mix.find((b) => b.key === '6–12h')?.count).toBe(3)
    expect(mix.reduce((n, b) => n + b.count, 0)).toBe(3)
  })

  it('is all zeros for anything that is not an array', () => {
    expect(normaliseLengthMix(undefined).every((b) => b.count === 0)).toBe(true)
    expect(normaliseLengthMix({ '<3h': 4 })).toHaveLength(5)
  })
})
