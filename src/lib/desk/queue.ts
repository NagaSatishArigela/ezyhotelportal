import type { DeskBooking, DeskToday } from '@/lib/api/desk'
import { formatDuration, formatISTTime } from '@/lib/ist'
import { isDue, isLate, isOverdue, isUnpaid, noShowAt, unpaidCancelsAt } from './status'

export type QueueKind = 'in' | 'out'
export interface QueueEvent {
  booking: DeskBooking
  kind: QueueKind
  time: number
}

export type QueueTab = 'next' | 'inhouse' | 'all'
export type AttentionFilter = 'overdue' | 'noshow' | 'late' | 'unpaid'

const HOUR = 3_600_000

/** Every arrival and departure the desk still has to handle today (prototype "events"). */
export function buildQueue(today: Pick<DeskToday, 'arrivals' | 'inHouse' | 'departures' | 'overdue' | 'noShows'>): QueueEvent[] {
  const seen = new Set<string>()
  const out: QueueEvent[] = []
  const add = (b: DeskBooking, kind: QueueKind) => {
    const key = `${b.id}:${kind}`
    if (seen.has(key)) return
    seen.add(key)
    out.push({ booking: b, kind, time: new Date(kind === 'in' ? b.checkInAt : b.checkOutAt).getTime() })
  }
  today.overdue.forEach((b) => add(b, 'out'))
  today.noShows.forEach((b) => add(b, 'in'))
  today.arrivals.filter((b) => isDue(b) || b.status === 'no_show').forEach((b) => add(b, 'in'))
  today.departures.filter((b) => b.status === 'checked_in').forEach((b) => add(b, 'out'))
  today.inHouse.forEach((b) => add(b, 'out'))
  return out
}

function priority(ev: QueueEvent, now: number): number {
  if (ev.kind === 'out' && isOverdue(ev.booking, now)) return 0
  if (ev.booking.status === 'no_show') return 1
  if (ev.kind === 'in' && isLate(ev.booking, now)) return 2
  return 3
}

export function sortQueue(list: QueueEvent[], now: number): QueueEvent[] {
  return [...list].sort((a, b) => priority(a, now) - priority(b, now) || a.time - b.time)
}

export const ATTENTION: { key: AttentionFilter; one: string; many: string; tone: 'red' | 'amber'; test: (e: QueueEvent, now: number) => boolean }[] = [
  { key: 'overdue', one: 'overdue check-out', many: 'overdue check-outs', tone: 'red', test: (e, n) => e.kind === 'out' && isOverdue(e.booking, n) },
  { key: 'noshow', one: 'no-show', many: 'no-shows', tone: 'red', test: (e) => e.booking.status === 'no_show' },
  { key: 'late', one: 'late arrival', many: 'late arrivals', tone: 'amber', test: (e, n) => e.kind === 'in' && isLate(e.booking, n) },
  { key: 'unpaid', one: 'unpaid booking', many: 'unpaid bookings', tone: 'amber', test: (e) => e.kind === 'in' && isUnpaid(e.booking) },
]

export function queueTab(events: QueueEvent[], tab: QueueTab, now: number): QueueEvent[] {
  if (tab === 'next') return sortQueue(events.filter((e) => e.time <= now + 2 * HOUR), now)
  if (tab === 'inhouse') return sortQueue(events.filter((e) => e.kind === 'out' && e.booking.status === 'checked_in'), now)
  return sortQueue(events, now)
}

export interface RowNote {
  text: string
  tone: 'plain' | 'danger' | 'warn'
}

/** The small line under the time in a queue row. */
export function rowNote(ev: QueueEvent, now: number): RowNote {
  const b = ev.booking
  if (b.status === 'no_show') return { text: 'No-show', tone: 'danger' }
  if (ev.kind === 'out' && isOverdue(b, now)) return { text: `⚠ Overdue ${formatDuration(now - new Date(b.checkOutAt).getTime())}`, tone: 'danger' }
  if (ev.kind === 'in' && isUnpaid(b)) {
    const at = unpaidCancelsAt(b)
    return { text: at ? `Auto-cancels ${formatISTTime(at)} unless paid in app` : 'Not paid yet in the app', tone: 'warn' }
  }
  if (ev.kind === 'in' && isLate(b, now)) {
    return { text: `${formatDuration(now - ev.time)} late · no-show at ${formatISTTime(noShowAt(b))}`, tone: 'warn' }
  }
  return { text: ev.time > now ? `in ${formatDuration(ev.time - now)}` : `${formatDuration(now - ev.time)} ago`, tone: 'plain' }
}
