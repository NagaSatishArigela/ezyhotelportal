import type { QueryClient } from '@tanstack/react-query'
import { deskKeys } from '@/lib/api/desk'

/**
 * After anything that changes bookings, rooms or desk money: refresh the desk
 * board (every ['desk', pid] query: today, timeline, bookings, free rooms,
 * handover…) and the owner views built on the same data.
 */
export function refreshPropertyViews(qc: QueryClient, propertyId: string | null): void {
  void qc.invalidateQueries({ queryKey: deskKeys.all(propertyId) })
  void qc.invalidateQueries({ queryKey: ['owner-dashboard', propertyId] })
  void qc.invalidateQueries({ queryKey: ['owner-rooms', propertyId] })
  void qc.invalidateQueries({ queryKey: ['owner-analytics', propertyId] })
}
