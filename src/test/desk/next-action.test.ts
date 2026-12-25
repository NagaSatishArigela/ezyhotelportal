import { describe, it, expect } from 'vitest'
import { deskState, nextAction, needsEarlyCheckoutConfirm, paymentDetail, paymentLine } from '@/lib/desk/status'
import type { DeskBooking } from '@/lib/api/desk'

const NOW = new Date('2026-12-06T13:45:00Z').getTime() // 7:15 PM IST
const MIN = 60_000
const at = (min: number) => new Date(NOW + min * MIN).toISOString()

function b(over: Partial<DeskBooking>): DeskBooking {
  return {
    id: 'x', bookingRef: 'EZ-1', roomTypeId: 'rt', checkInAt: at(10), checkOutAt: at(190), durationHours: 3, guestCount: 2,
    guestName: 'Ravi K', guestPhone: '9849066231', totalAmountPaise: 100000, status: 'confirmed', paymentStatus: 'success', ...over,
  }
}

describe('nextAction (prototype nextAct)', () => {
  it('no-show → Reinstate', () => {
    expect(nextAction(b({ status: 'no_show' }), NOW)).toEqual({ kind: 'reinstate', label: 'Reinstate', tone: 'outline' })
  })

  it('in house → Check out, red when overdue past the 15 min grace', () => {
    expect(nextAction(b({ status: 'checked_in', checkOutAt: at(30) }), NOW)).toEqual({ kind: 'checkout', label: 'Check out', tone: 'dark' })
    expect(nextAction(b({ status: 'checked_in', checkOutAt: at(-10) }), NOW)).toMatchObject({ tone: 'dark' })
    expect(nextAction(b({ status: 'checked_in', checkOutAt: at(-16) }), NOW)).toMatchObject({ kind: 'checkout', tone: 'danger' })
  })

  it('unpaid app booking → Call guest', () => {
    expect(nextAction(b({ status: 'pending_payment', paymentStatus: 'pending' }), NOW)).toMatchObject({ kind: 'call', label: 'Call guest' })
  })

  it('paid arrival inside the window (from 15 min before) → Check in', () => {
    expect(nextAction(b({ checkInAt: at(15) }), NOW)).toMatchObject({ kind: 'checkin', label: 'Check in', tone: 'brand' })
    expect(nextAction(b({ checkInAt: at(-10) }), NOW)).toMatchObject({ kind: 'checkin' })
  })

  it('paid arrival too early → wait with the IST opening time', () => {
    // check-in 8:00 PM IST → opens 7:45 PM IST
    expect(nextAction(b({ checkInAt: at(45) }), NOW)).toEqual({ kind: 'wait', label: 'Check-in opens 7:45 PM' })
  })

  it('finished, cancelled and voided bookings have no action', () => {
    expect(nextAction(b({ status: 'completed' }), NOW)).toBeNull()
    expect(nextAction(b({ status: 'cancelled' }), NOW)).toBeNull()
    expect(nextAction(b({ status: 'voided' }), NOW)).toBeNull()
  })
})

describe('deskState (prototype stLabel)', () => {
  it('labels each case', () => {
    expect(deskState(b({ status: 'completed' }), NOW)).toBe('checked_out')
    expect(deskState(b({ status: 'cancelled' }), NOW)).toBe('cancelled')
    expect(deskState(b({ status: 'no_show' }), NOW)).toBe('no_show')
    expect(deskState(b({ status: 'checked_in', checkOutAt: at(-30) }), NOW)).toBe('overdue')
    expect(deskState(b({ status: 'checked_in' }), NOW)).toBe('in_house')
    expect(deskState(b({ status: 'pending_payment', paymentStatus: 'pending' }), NOW)).toBe('unpaid')
    expect(deskState(b({ checkInAt: at(-5) }), NOW)).toBe('due_now')
    expect(deskState(b({ checkInAt: at(120) }), NOW)).toBe('arriving_later')
  })

  it('asks before an early check-out only when more than 15 min remain', () => {
    expect(needsEarlyCheckoutConfirm(b({ status: 'checked_in', checkOutAt: at(60) }), NOW)).toBe(true)
    expect(needsEarlyCheckoutConfirm(b({ status: 'checked_in', checkOutAt: at(10) }), NOW)).toBe(false)
  })
})

describe('payment lines', () => {
  it('cancel and refund: the refund shows even before the gateway marks it refunded', () => {
    const cancelled = b({ status: 'cancelled', paymentStatus: 'success', refundAmountPaise: 378000 })
    expect(paymentLine(cancelled)).toBe('Refund of ₹3,780 started')
    expect(paymentDetail(cancelled)).toBe('Refund of ₹3,780 started')
    expect(paymentLine(b({ paymentStatus: 'refunded', refundAmountPaise: 100000 }))).toBe('Refunded ₹1,000')
  })

  it('an unpaid booking that is over is "Not paid", not "auto-cancels"', () => {
    expect(paymentDetail(b({ status: 'cancelled', paymentStatus: 'pending' }))).toBe('Not paid')
    expect(paymentDetail(b({ status: 'pending_payment', paymentStatus: 'pending' }))).toBe('Unpaid · auto-cancels unless paid in app')
    expect(paymentLine(b({ status: 'confirmed', paymentStatus: 'success' }))).toBe('Paid in app')
  })

  it('walk-ins show the desk payment method', () => {
    expect(paymentLine(b({ source: 'walk_in', paymentMethod: 'hotel_upi' }))).toMatch(/at desk$/)
  })
})
