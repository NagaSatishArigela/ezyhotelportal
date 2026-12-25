import { describe, expect, it } from 'vitest'
import {
  EMPTY_FESTIVAL_FORM,
  changeLabel,
  dateRangeLabel,
  festivalFormProblems,
  formToInput,
  previewFestival,
  priceChangeLine,
} from '@/lib/festival-prices'

const room = { hourlyRatePaise: 20_000, fulldayRatePaise: 100_000 }
const today = '2027-01-01'
const form = { ...EMPTY_FESTIVAL_FORM, name: 'Diwali', startsOn: '2027-10-27', endsOn: '2027-10-31' }

describe('festival price labels', () => {
  it('reads date ranges in plain words', () => {
    expect(dateRangeLabel('2027-10-27', '2027-10-31')).toBe('Oct 27 to 31, 2027')
    expect(dateRangeLabel('2027-09-30', '2027-10-02')).toBe('Sep 30 to Oct 2, 2027')
    expect(dateRangeLabel('2026-12-31', '2027-01-01')).toBe('Dec 31, 2026 to Jan 1, 2027')
    expect(dateRangeLabel('2027-03-10', '2027-03-10')).toBe('Mar 10, 2027')
  })

  it('says what the rule changes', () => {
    expect(changeLabel({ mode: 'percent', percent: 20, hourlyRatePaise: null, fulldayRatePaise: null })).toBe('20% above normal')
    expect(changeLabel({ mode: 'percent', percent: -10, hourlyRatePaise: null, fulldayRatePaise: null })).toBe('10% below normal')
    expect(changeLabel({ mode: 'fixed', percent: null, hourlyRatePaise: 35_000, fulldayRatePaise: 200_000 })).toBe('₹350 an hour, ₹2,000 a day')
  })

  it('shows normal and festival prices side by side', () => {
    expect(priceChangeLine(room, { hourlyRatePaise: 24_000, fulldayRatePaise: 120_000 })).toBe('₹200 → ₹240 an hour · ₹1,000 → ₹1,200 a day')
    expect(priceChangeLine({ hourlyRatePaise: null, fulldayRatePaise: 100_000 }, { hourlyRatePaise: null, fulldayRatePaise: 120_000 })).toBe('₹1,000 → ₹1,200 a day')
  })
})

describe('previewFestival', () => {
  it('matches the server: percent in whole rupees, at most 50% above normal', () => {
    expect(previewFestival(room, { mode: 'percent', percent: 20 })).toEqual({ hourlyRatePaise: 24_000, fulldayRatePaise: 120_000 })
    expect(previewFestival(room, { mode: 'percent', percent: 80 })).toEqual({ hourlyRatePaise: 30_000, fulldayRatePaise: 150_000 })
    expect(previewFestival(room, { mode: 'fixed', fulldayRatePaise: 130_000 })).toEqual({ hourlyRatePaise: 20_000, fulldayRatePaise: 130_000 })
  })
})

describe('festivalFormProblems', () => {
  it('accepts a sound percent rule', () => {
    expect(festivalFormProblems(form, today, null)).toEqual([])
  })

  it('catches missing names, dates out of order, long ranges and past dates', () => {
    expect(festivalFormProblems({ ...form, name: ' ' }, today, null)).toContain('Give the festival price a name.')
    expect(festivalFormProblems({ ...form, endsOn: '2027-10-20' }, today, null)).toContain('The end date must be on or after the start date.')
    expect(festivalFormProblems({ ...form, endsOn: '2027-12-31' }, today, null)).toContain('A festival price can cover at most 31 days.')
    expect(festivalFormProblems(form, '2027-11-01', null)).toContain('The dates have already passed.')
    expect(festivalFormProblems({ ...form, startsOn: '' }, today, null)).toContain('Choose the start and end dates.')
  })

  it('keeps the percent within 50% either way', () => {
    expect(festivalFormProblems({ ...form, percent: '51' }, today, null)).toContain('A festival price can be at most 50% above normal.')
    expect(festivalFormProblems({ ...form, percent: '-55' }, today, null)).toContain('A festival price can be at most 50% below normal.')
    expect(festivalFormProblems({ ...form, percent: '0' }, today, null)).toContain('Enter a whole percent other than 0.')
  })

  it('checks fixed prices against the room', () => {
    const fixed = { ...form, mode: 'fixed' as const, roomTypeId: 'rt-1', hourlyRupees: '301', dayRupees: '' }
    expect(festivalFormProblems(fixed, today, room)).toContain('A festival price can be at most 50% above normal.')
    expect(festivalFormProblems({ ...fixed, hourlyRupees: '300' }, today, room)).toEqual([])
    expect(festivalFormProblems({ ...fixed, roomTypeId: '' }, today, null)).toContain('Pick one room type for a fixed festival price.')
    expect(festivalFormProblems({ ...fixed, hourlyRupees: '' }, today, room)).toContain('Enter the festival hourly price, day price, or both.')
  })

  it('sends paise and drops the fields the mode does not use', () => {
    expect(formToInput({ ...form, mode: 'fixed', roomTypeId: 'rt-1', hourlyRupees: '250', dayRupees: '' })).toEqual({
      name: 'Diwali', roomTypeId: 'rt-1', startsOn: '2027-10-27', endsOn: '2027-10-31', mode: 'fixed',
      percent: null, hourlyRatePaise: 25_000, fulldayRatePaise: null,
    })
    expect(formToInput(form)).toMatchObject({ roomTypeId: null, mode: 'percent', percent: 20, hourlyRatePaise: null })
  })
})
