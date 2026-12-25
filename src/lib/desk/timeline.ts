import { istDateString } from '@/lib/ist'
import type { TimelineBooking } from '@/lib/api/desk'
import { CHECKIN_OPENS_MIN, CHECKOUT_GRACE_MIN } from './status'

export type BarLook = 'checked_out' | 'no_show' | 'cancelled' | 'overdue' | 'in_house' | 'unpaid' | 'due_now' | 'arriving_later'

export function barLook(b: TimelineBooking, now: number): BarLook {
  const start = new Date(b.start).getTime()
  const end = new Date(b.end).getTime()
  if (b.status === 'completed') return 'checked_out'
  if (b.status === 'no_show') return 'no_show'
  if (b.status === 'cancelled' || b.status === 'voided') return 'cancelled'
  if (b.status === 'checked_in') return now > end + CHECKOUT_GRACE_MIN * 60_000 ? 'overdue' : 'in_house'
  if (b.status === 'pending_payment') return 'unpaid'
  return now >= start - CHECKIN_OPENS_MIN * 60_000 ? 'due_now' : 'arriving_later'
}

export const BAR_CLASS: Record<BarLook, string> = {
  checked_out: 'bg-navy-100 border-[1.5px] border-navy-500 text-navy-700',
  no_show: 'bg-white border-[1.5px] border-dashed border-error-700 text-error-800 line-through',
  cancelled: 'bg-white border-[1.5px] border-dashed border-navy-400 text-navy-600 line-through',
  overdue: 'bg-error-50 border-2 border-error-700 text-error-800',
  in_house: 'bg-navy-900 text-white',
  unpaid: 'bg-warning-50 border-[1.5px] border-dashed border-warning-700 text-warning-800',
  due_now: 'bg-primary-700 text-white',
  arriving_later: 'bg-white border-[1.5px] border-navy-500 text-navy-900',
}

export const BAR_LABEL: Record<BarLook, string> = {
  checked_out: 'Checked out',
  no_show: 'No-show',
  cancelled: 'Cancelled',
  overdue: 'Overdue',
  in_house: 'In house',
  unpaid: 'Unpaid',
  due_now: 'Due now',
  arriving_later: 'Arriving later',
}

export interface PlacedBar {
  booking: TimelineBooking
  lane: number
  leftPct: number
  widthPct: number
  bufferPct: number
}

/** Stack bookings into lanes so overlapping stays never cover each other. */
export function placeBars(bookings: TimelineBooking[], from: string, to: string): { bars: PlacedBar[]; lanes: number } {
  const w0 = new Date(from).getTime()
  const w1 = new Date(to).getTime()
  const span = Math.max(1, w1 - w0)
  const pct = (t: number) => ((Math.min(Math.max(t, w0), w1) - w0) / span) * 100
  const lanes: number[] = []
  const bars = bookings
    .filter((b) => b.status !== 'cancelled' && b.status !== 'voided')
    .map((b) => ({ b, s: new Date(b.start).getTime(), e: new Date(b.end).getTime(), u: new Date(b.blockedUntil || b.end).getTime() }))
    .filter((x) => x.u > w0 && x.s < w1)
    .sort((a, b) => a.s - b.s)
    .map(({ b, s, e, u }) => {
      let lane = lanes.findIndex((end) => end <= s)
      if (lane < 0) { lane = lanes.length; lanes.push(0) }
      lanes[lane] = Math.max(u, e)
      const left = pct(s)
      return { booking: b, lane, leftPct: left, widthPct: Math.max(pct(e) - left, 1.5), bufferPct: Math.max(pct(u) - pct(e), 0) }
    })
  return { bars, lanes: Math.max(lanes.length, 1) }
}

/** The availability page opens on today's date in India, whatever the PC's clock zone. */
export function defaultAvailabilityDate(now: Date = new Date()): string {
  return istDateString(now)
}
