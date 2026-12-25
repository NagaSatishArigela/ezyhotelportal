import type { DeskActionName, DeskBooking } from '@/lib/api/desk'
import { formatDuration, formatISTTime } from '@/lib/ist'
import { inr, paymentMethodLabel } from './labels'

// Desk status rules, ported from the partner UX prototype (stLabel / stPill /
// nextAct) and the M11 contract. Pure functions of a booking and "now" so the
// queue, the bookings list and the booking page always agree.

const MIN = 60_000
/** Check-in opens this many minutes before the booked time. */
export const CHECKIN_OPENS_MIN = 15
/** Grace after check-out before a stay counts as overdue. */
export const CHECKOUT_GRACE_MIN = 15

type B = Pick<DeskBooking, 'status' | 'checkInAt' | 'checkOutAt' | 'durationHours'> &
  Partial<Pick<DeskBooking, 'paymentStatus' | 'source' | 'createdAt' | 'allowedActions'>>

const t = (iso: string) => new Date(iso).getTime()
const ms = (now: Date | number) => (typeof now === 'number' ? now : now.getTime())

export function isDue(b: B): boolean {
  return b.status === 'confirmed' || b.status === 'pending_payment'
}

export function isPaid(b: B): boolean {
  if (b.paymentStatus) return b.paymentStatus === 'success'
  return b.status !== 'pending_payment'
}

export function isUnpaid(b: B): boolean {
  return isDue(b) && !isPaid(b)
}

/** Server rule: no-show after 15 min for stays under 3 h, 30 min otherwise. */
export function noShowAfterMin(b: B): number {
  return b.durationHours < 3 ? 15 : 30
}

export function isOverdue(b: B, now: Date | number): boolean {
  return b.status === 'checked_in' && ms(now) > t(b.checkOutAt) + CHECKOUT_GRACE_MIN * MIN
}

export function isLate(b: B, now: Date | number): boolean {
  return isDue(b) && ms(now) > t(b.checkInAt)
}

export function checkInOpensAt(b: B): Date {
  return new Date(t(b.checkInAt) - CHECKIN_OPENS_MIN * MIN)
}

export function noShowAt(b: B): Date {
  return new Date(t(b.checkInAt) + noShowAfterMin(b) * MIN)
}

export function canCheckIn(b: B, now: Date | number): boolean {
  const n = ms(now)
  return b.status === 'confirmed' && isPaid(b) && n >= checkInOpensAt(b).getTime() && n <= noShowAt(b).getTime()
}

/** Unpaid app bookings hold the room 10 min for stays under 24 h, 30 min otherwise. */
export function unpaidCancelsAt(b: B): Date | null {
  if (!isUnpaid(b) || !b.createdAt) return null
  return new Date(t(b.createdAt) + (b.durationHours < 24 ? 10 : 30) * MIN)
}

export type DeskState =
  | 'checked_out' | 'cancelled' | 'no_show' | 'overdue' | 'in_house' | 'unpaid' | 'due_now' | 'arriving_later'

export function deskState(b: B, now: Date | number): DeskState {
  if (b.status === 'completed') return 'checked_out'
  if (b.status === 'cancelled' || b.status === 'voided') return 'cancelled'
  if (b.status === 'no_show') return 'no_show'
  if (isOverdue(b, now)) return 'overdue'
  if (b.status === 'checked_in') return 'in_house'
  if (isUnpaid(b)) return 'unpaid'
  if (isLate(b, now) || canCheckIn(b, now)) return 'due_now'
  return 'arriving_later'
}

export const STATE_LABEL: Record<DeskState, string> = {
  checked_out: 'Checked out',
  cancelled: 'Cancelled',
  no_show: 'No-show',
  overdue: 'Overdue',
  in_house: 'In house',
  unpaid: 'Unpaid',
  due_now: 'Due now',
  arriving_later: 'Arriving later',
}

/** Pill colours from the prototype's stPill. */
export const STATE_PILL_CLASS: Record<DeskState, string> = {
  checked_out: 'bg-navy-100 text-navy-700',
  cancelled: 'bg-navy-100 text-navy-700',
  no_show: 'bg-error-50 text-error-800',
  overdue: 'bg-error-50 text-error-800',
  in_house: 'bg-navy-900 text-white',
  unpaid: 'bg-warning-50 text-warning-800',
  due_now: 'bg-primary-700 text-white',
  arriving_later: 'bg-navy-100 text-navy-900',
}

export type NextActionKind = 'reinstate' | 'checkout' | 'call' | 'checkin'
export type NextActionTone = 'brand' | 'dark' | 'danger' | 'outline'

export type NextAction =
  | { kind: NextActionKind; label: string; tone: NextActionTone }
  | { kind: 'wait'; label: string }
  | null

const ACTION_NAME: Partial<Record<NextActionKind, DeskActionName>> = {
  reinstate: 'reinstate',
  checkout: 'check_out',
  checkin: 'check_in',
}

/**
 * The one thing the desk should do next for a booking (prototype nextAct).
 * When the server sends `allowedActions`, an action it doesn't allow is not offered.
 */
export function nextAction(b: B, now: Date | number): NextAction {
  const a = nextActionByStatus(b, now)
  if (!a || a.kind === 'wait' || !Array.isArray(b.allowedActions)) return a
  const name = ACTION_NAME[a.kind]
  return name && !b.allowedActions.includes(name) ? null : a
}

function nextActionByStatus(b: B, now: Date | number): NextAction {
  if (b.status === 'no_show') return { kind: 'reinstate', label: 'Reinstate', tone: 'outline' }
  if (b.status === 'checked_in') {
    return { kind: 'checkout', label: 'Check out', tone: isOverdue(b, now) ? 'danger' : 'dark' }
  }
  if (isDue(b) && !isPaid(b)) return { kind: 'call', label: 'Call guest', tone: 'outline' }
  if (canCheckIn(b, now)) return { kind: 'checkin', label: 'Check in', tone: 'brand' }
  if (b.status === 'confirmed') {
    if (ms(now) < checkInOpensAt(b).getTime()) {
      return { kind: 'wait', label: `Check-in opens ${formatISTTime(checkInOpensAt(b))}` }
    }
    // Past the no-show time but not yet swept by the server: still let the desk check them in.
    return { kind: 'checkin', label: 'Check in', tone: 'brand' }
  }
  return null
}

export const ACTION_TONE_CLASS: Record<NextActionTone, string> = {
  brand: 'bg-primary-700 text-white hover:bg-primary-800 border-0',
  dark: 'bg-navy-900 text-white hover:bg-navy-800 border-0',
  danger: 'bg-error-700 text-white hover:bg-error-800 border-0',
  outline: 'bg-white text-navy-900 border border-navy-200 hover:bg-navy-50',
}

/** A stay running past its check-out by more than `checkOutAt`: "1h 5m". */
export function overdueBy(b: B, now: Date | number): string {
  return formatDuration(ms(now) - t(b.checkOutAt))
}

/** Remaining time of an in-house stay. */
export function timeLeftMs(b: B, now: Date | number): number {
  return t(b.checkOutAt) - ms(now)
}

/** Early check-out needs a confirm when more than the grace remains (server returns 409 early_checkout). */
export function needsEarlyCheckoutConfirm(b: B, now: Date | number): boolean {
  return b.status === 'checked_in' && timeLeftMs(b, now) > CHECKOUT_GRACE_MIN * MIN
}

const CLOSED = new Set(['cancelled', 'voided', 'no_show'])

/**
 * A refund the server recorded. After "Cancel and refund" the server keeps the
 * payment status until the gateway confirms, so a refund amount alone means
 * the refund has started.
 */
export function refundLine(b: DeskBooking): string | null {
  const amount = b.refundAmountPaise ?? 0
  if (b.paymentStatus === 'refunded') return amount > 0 ? `Refunded ${inr(amount)}` : 'Refunded'
  if (amount > 0) return `Refund of ${inr(amount)} started`
  return null
}

/** How the booking was paid, as shown in the bookings list. */
export function paymentLine(b: DeskBooking): string {
  if (b.source === 'walk_in') return b.paymentMethod && b.paymentMethod !== 'online' ? `${paymentMethodLabel(b.paymentMethod)} at desk` : 'Paid at desk'
  const refund = refundLine(b)
  if (refund) return refund
  if (isPaid(b)) return b.paymentMethod && b.paymentMethod !== 'online' ? `${paymentMethodLabel(b.paymentMethod)} at desk` : 'Paid in app'
  return CLOSED.has(b.status) ? 'Not paid' : 'Unpaid'
}

/** The longer payment line on the booking page. */
export function paymentDetail(b: DeskBooking): string {
  if (b.source === 'walk_in') return b.paymentMethod && b.paymentMethod !== 'online' ? `Paid at the desk · ${paymentMethodLabel(b.paymentMethod)}` : 'Paid at the desk'
  const refund = refundLine(b)
  if (refund) return refund
  if (isPaid(b)) return 'Paid in app'
  return CLOSED.has(b.status) ? 'Not paid' : 'Unpaid · auto-cancels unless paid in app'
}
