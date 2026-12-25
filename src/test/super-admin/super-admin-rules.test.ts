import { describe, expect, it } from 'vitest'
import { festivalDateProblems, parseCommission, parsePercents } from '@/lib/super-admin-rules'

describe('super admin festival and commission checks', () => {
  it('reads ready-made increases', () => {
    expect(parsePercents('30, 10 20%')).toEqual([10, 20, 30])
    expect(parsePercents('')).toEqual([])
    expect(parsePercents('10, 10')).toBe('Each increase once')
    expect(parsePercents('0, 12.5')).toBe('Whole percents from 1 to 100, separated by commas')
    expect(parsePercents('1,2,3,4,5,6,7')).toBe('At most 6 increases')
  })

  it("reads a hotel's commission rate", () => {
    expect(parseCommission('')).toBeNull()
    expect(parseCommission('8.5%')).toBe(8.5)
    expect(parseCommission('31')).toBe('Enter a rate from 0 to 30%')
    expect(parseCommission('8.555')).toBe('Use at most two decimals')
  })

  it('checks festival dates', () => {
    expect(festivalDateProblems({ name: 'Bonalu', startsOn: '2027-07-11', endsOn: '2027-07-12' })).toEqual([])
    expect(festivalDateProblems({ name: 'B', startsOn: '', endsOn: '' })).toEqual(['Give the festival a name.', 'Choose the first and last day.'])
    expect(festivalDateProblems({ name: 'Bonalu', startsOn: '2027-07-12', endsOn: '2027-07-11' })).toEqual(['The last day must be on or after the first day.'])
  })
})
