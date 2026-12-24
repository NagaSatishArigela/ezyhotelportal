import { describe, it, expect, vi, afterEach } from 'vitest'
import { istDateString, formatISTClock, formatISTTime, istToISO, addDays, stayLabel } from '@/lib/ist'
import { defaultAvailabilityDate } from '@/pages/desk/AvailabilityPage'

describe('IST dates', () => {
  afterEach(() => vi.useRealTimers())

  it('uses the India date, not the UTC date', () => {
    // 00:30 IST on 25 Dec is still 24 Dec in UTC.
    const d = new Date('2026-12-24T19:00:00Z')
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-24')
    expect(istDateString(d)).toBe('2026-12-25')
  })

  it('the availability page defaults to today in IST', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T19:00:00Z'))
    expect(defaultAvailabilityDate()).toBe('2026-12-25')
    vi.setSystemTime(new Date('2026-12-24T18:00:00Z'))
    expect(defaultAvailabilityDate()).toBe('2026-12-24')
  })

  it('formats the desk clock in IST', () => {
    const d = new Date('2026-12-06T13:45:00Z')
    expect(formatISTTime(d)).toBe('7:15 PM')
    expect(formatISTClock(d)).toBe('Sun, 6 Dec · 7:15 PM IST')
  })

  it('converts IST wall time and adds days across month ends', () => {
    expect(istToISO('2026-12-06', '19:30')).toBe('2026-12-06T14:00:00.000Z')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('labels stay lengths', () => {
    expect(stayLabel(5)).toBe('5 h')
    expect(stayLabel(24)).toBe('1 day')
    expect(stayLabel(26)).toBe('1 day + 2 h')
    expect(stayLabel(72)).toBe('3 days')
  })
})
