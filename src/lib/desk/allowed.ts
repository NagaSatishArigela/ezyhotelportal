import type { DeskActionName, DeskBooking } from '@/lib/api/desk'
import type { PropertyRole } from '@/types'

const MIN = 60_000
/** A manager may cancel a walk-in this long after it was booked (server rule). */
export const MANAGER_WALK_IN_CANCEL_MIN = 15

type B = Pick<DeskBooking, 'checkInAt'> & Partial<Pick<DeskBooking, 'allowedActions' | 'source' | 'createdAt'>>

/**
 * Role rule for older servers that don't send `allowedActions`. STAFF can't
 * cancel or refund; a MANAGER can cancel an app booking only before its
 * check-in time and a walk-in only in its first 15 minutes; the OWNER any time.
 */
function roleAllows(b: B, action: DeskActionName, role: PropertyRole | null, now: number): boolean {
  if (action !== 'cancel') return true
  if (role === 'OWNER') return true
  if (role !== 'MANAGER') return false
  if (b.source === 'walk_in') return !!b.createdAt && now - new Date(b.createdAt).getTime() <= MANAGER_WALK_IN_CANCEL_MIN * MIN
  return now < new Date(b.checkInAt).getTime()
}

/**
 * May this user do `action` on the booking now? The server's `allowedActions`
 * decides when it is present. Otherwise `statusOk` (the booking's state) and
 * the role rule above decide.
 */
export function deskCan(b: B, action: DeskActionName, role: PropertyRole | null, now: number, statusOk = true): boolean {
  if (Array.isArray(b.allowedActions)) return b.allowedActions.includes(action)
  return statusOk && roleAllows(b, action, role, now)
}
