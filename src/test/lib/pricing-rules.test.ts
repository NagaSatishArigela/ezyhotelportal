import { describe, expect, it } from 'vitest'
import {
  bufferTradeoffNote,
  capFromHours,
  capSentence,
  checkRoomRates,
  isIndianMobile,
  normaliseMinStay,
  stayLabel,
} from '@/lib/pricing-rules'
import { mapStep3 } from '@/lib/onboarding-mapping'

describe('checkRoomRates — live rate checks', () => {
  it('accepts an hourly rate in range and a day price of at least 4×', () => {
    const r = checkRoomRates({ hourly: 300, fullday: 1200 })
    expect(r.valid).toBe(true)
    expect(r.messages).toEqual([])
  })

  it('rejects an hourly rate below ₹100 or above ₹5,000', () => {
    expect(checkRoomRates({ hourly: 50, fullday: 1000 }).hourly).toBe('Hourly rate must be between ₹100 and ₹5,000.')
    expect(checkRoomRates({ hourly: 5001, fullday: 50000 }).hourly).toBe('Hourly rate must be between ₹100 and ₹5,000.')
    expect(checkRoomRates({ hourly: 100, fullday: 400 }).valid).toBe(true)
    expect(checkRoomRates({ hourly: 5000, fullday: 20000 }).valid).toBe(true)
  })

  it('asks for a day price of at least 4× the hourly rate, naming the minimum', () => {
    const r = checkRoomRates({ hourly: 300, fullday: 1000 })
    expect(r.valid).toBe(false)
    expect(r.fullday).toBe('Full-day price must be at least 4× the hourly rate (₹1,200 or more).')
    expect(r.hourly).toBeUndefined()
  })

  it('asks for whole rupees', () => {
    expect(checkRoomRates({ hourly: 150.5, fullday: 1000 }).hourly).toBe('Enter the hourly rate in whole rupees.')
    expect(checkRoomRates({ hourly: 150, fullday: 999.5 }).fullday).toBe('Enter the full-day price in whole rupees.')
  })

  it('needs at least one price, or the required ones', () => {
    expect(checkRoomRates({ hourly: null, fullday: null }).form).toBe('Set an hourly rate, a full-day price, or both.')
    const req = checkRoomRates({ hourly: null, fullday: null }, undefined, { requireHourly: true, requireFullday: true })
    expect(req.hourly).toBe('Enter an hourly rate.')
    expect(req.fullday).toBe('Enter a full-day price.')
    expect(req.form).toBeUndefined()
  })

  it('treats NaN as not set', () => {
    expect(checkRoomRates({ hourly: Number.NaN, fullday: 2000 }).valid).toBe(true)
  })
})

describe('cap point and labels', () => {
  it('finds the hour from which the full-day price applies', () => {
    expect(capFromHours(300, 2400)).toBe(8)
    expect(capFromHours(300, 2500)).toBe(9)
    expect(capFromHours(100, 2400)).toBeNull() // 24 h: no cap under a day
    expect(capFromHours(null, 2400)).toBeNull()
  })

  it('writes the cap sentence', () => {
    expect(capSentence(8, true, true)).toBe('Stays of 8 hours or more cost the full-day price.')
    expect(capSentence(null, true, true)).toBe('Every stay under 24 hours is charged by the hour.')
    expect(capSentence(null, false, true)).toMatch(/Set a full-day price/)
    expect(capSentence(null, true, false)).toBe('This room type is sold by the full day only.')
  })

  it('labels stays in hours and days', () => {
    expect(stayLabel(5)).toBe('5 h')
    expect(stayLabel(24)).toBe('1 day')
    expect(stayLabel(26)).toBe('1 day + 2 h')
    expect(stayLabel(51)).toBe('2 days + 3 h')
  })
})

describe('minimum stay', () => {
  it('only allows 1, 2 or 3 hours; anything else shows as 3', () => {
    expect(normaliseMinStay(1)).toBe(1)
    expect(normaliseMinStay('2')).toBe(2)
    expect(normaliseMinStay(5)).toBe(3)
    expect(normaliseMinStay(undefined)).toBe(3)
  })

  it('explains the cleaning-buffer trade-off for 1- and 2-hour minimums only', () => {
    expect(bufferTradeoffNote(1, 30)).toBe(
      'A 1-hour stay keeps the room busy 90 minutes (stay plus cleaning) for 60 minutes of billing. Hotels that want many short stays often pair them with a 15-minute cleaning buffer.',
    )
    expect(bufferTradeoffNote(2, 15)).toBe('A 2-hour stay keeps the room busy 135 minutes (stay plus cleaning) for 120 minutes of billing.')
    expect(bufferTradeoffNote(3, 60)).toBeNull()
  })

  it('onboarding mapping no longer clamps 4–6 hours to 3: it leaves the value out', () => {
    expect(mapStep3({ 2: { minBookingHours: 2 } }).minBookingHours).toBe('2')
    expect(mapStep3({ 2: { minBookingHours: 5 } }).minBookingHours).toBeUndefined()
  })
})

describe('isIndianMobile', () => {
  it('accepts 10 digits starting 6–9', () => {
    expect(isIndianMobile('9848012345')).toBe(true)
    expect(isIndianMobile('5848012345')).toBe(false)
    expect(isIndianMobile('98480 12345')).toBe(false)
  })
})
