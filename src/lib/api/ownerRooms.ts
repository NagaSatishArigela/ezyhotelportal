import type { DormitoryDetails } from '@/lib/accommodation'
import { api } from '../api'
import { apiErrorBody, apiErrorStatus } from '@/lib/api-error'

/** Room types are fixed (AC, Non-AC, Suite, Dorm) and unique per property. */
export type OwnerRoomType = 'ac' | 'nonac' | 'dorm' | 'suite'

export interface OwnerRoom {
  dormitory?: DormitoryDetails | null
  id: string
  type: OwnerRoomType
  count: number
  hourlyRatePaise: number | null
  fulldayRatePaise: number | null
  maxOccupancy: number | null
  /** M11: rooms of this type that can't be sold right now (set on the Availability page). */
  outOfOrderCount?: number
  outOfOrderReason?: string | null
  /** M11: owner stopped selling this room type. */
  isPaused?: boolean
}

export interface UpdateOwnerRoom {
  count?: number
  hourlyRate?: number // rupees (server converts to paise)
  fulldayRate?: number // rupees
  maxOccupancy?: number
}

/** A future booking that still needs a room when the owner lowers the count (409). */
export interface RoomCountClash {
  bookingRef: string
  checkInAt: string
  checkOutAt: string
}

/** The clash list from a 409 on PATCH rooms/:roomId; null for any other error. */
export function roomCountClashes(err: unknown): { message: string; clashes: RoomCountClash[] } | null {
  if (apiErrorStatus(err) !== 409) return null
  const body = apiErrorBody(err)
  const raw = body?.clashes
  if (!Array.isArray(raw)) return null
  const clashes = raw.filter(
    (c): c is RoomCountClash =>
      !!c && typeof (c as RoomCountClash).bookingRef === 'string'
      && typeof (c as RoomCountClash).checkInAt === 'string'
      && typeof (c as RoomCountClash).checkOutAt === 'string',
  )
  const message = typeof body?.message === 'string' ? body.message : 'Future bookings still need these rooms.'
  return { message, clashes }
}

export const ownerRoomsApi = {
  /** GET /properties/:id/rooms {O}. */
  list(propertyId: string): Promise<OwnerRoom[]> {
    return api.get<OwnerRoom[]>(`/properties/${propertyId}/rooms`).then((r) => r.data)
  },
  /** PATCH /properties/:id/rooms/:roomId {O}. 409 `{ message, clashes }` when the count drops below future bookings. */
  update(propertyId: string, roomId: string, body: UpdateOwnerRoom): Promise<OwnerRoom> {
    return api.patch<OwnerRoom>(`/properties/${propertyId}/rooms/${roomId}`, body).then((r) => r.data)
  },
  /** PATCH /owner/properties/:id/rooms/:roomId/pause {O} — stop or resume selling this room type (desk rooms controller). */
  setPaused(propertyId: string, roomId: string, paused: boolean): Promise<OwnerRoom> {
    return api.patch<OwnerRoom>(`/owner/properties/${propertyId}/rooms/${roomId}/pause`, { paused }).then((r) => r.data)
  },
}
