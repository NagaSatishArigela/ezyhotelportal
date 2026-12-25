import { api } from '../api'

export type CleaningBufferMinutes = 15 | 30 | 45 | 60
export type MinBookingHours = 1 | 2 | 3

/** GET/PATCH /properties/:id/settings {O}. Times are HH:MM, IST. */
export interface OwnerSettings {
  receptionMobile: string | null
  receptionLandline: string | null
  defaultCheckinTime: string | null
  defaultCheckoutTime: string | null
  /** Hotel minimum stay: 1, 2 or 3 hours (empty = 3). */
  minBookingHours: number | null
  /** false = public listing paused. */
  isActive: boolean
  houseRules: unknown
  // ── M11 ──
  cleaningBufferMinutes?: number
  checkinFrom?: string
  checkinTo?: string
  nightDesk?: boolean
  requireGuestId?: boolean
  managersSeeRevenue?: boolean
  couplesWelcome?: boolean
  localIdAccepted?: boolean
  minGuestAge?: number
  dailyReportEmail?: boolean
  whatsappAlerts?: boolean
}

export interface UpdateOwnerSettings {
  receptionMobile?: string
  receptionLandline?: string | null
  defaultCheckinTime?: string
  defaultCheckoutTime?: string
  /** 1, 2 or 3 */
  minBookingHours?: number
  isActive?: boolean
  cleaningBufferMinutes?: CleaningBufferMinutes
  checkinFrom?: string
  checkinTo?: string
  nightDesk?: boolean
  requireGuestId?: boolean
  managersSeeRevenue?: boolean
  couplesWelcome?: boolean
  localIdAccepted?: boolean
  /** 18–25 */
  minGuestAge?: number
  dailyReportEmail?: boolean
  whatsappAlerts?: boolean
}

export const ownerSettingsApi = {
  get(propertyId: string): Promise<OwnerSettings> {
    return api.get<OwnerSettings>(`/properties/${propertyId}/settings`).then((r) => r.data)
  },
  update(propertyId: string, body: UpdateOwnerSettings): Promise<OwnerSettings> {
    return api.patch<OwnerSettings>(`/properties/${propertyId}/settings`, body).then((r) => r.data)
  },
}
