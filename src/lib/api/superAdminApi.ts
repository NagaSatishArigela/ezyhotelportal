import { api } from '@/lib/api'

export type AdminRole = 'ADMIN' | 'SUPER_ADMIN'
export type AdminStatus = 'active' | 'suspended' | 'deleted'

export interface AdminUser {
  id: string
  name: string | null
  phone: string
  email: string
  globalRole: AdminRole
  status: AdminStatus
  createdAt: string
}

export interface AdminListResult {
  items: AdminUser[]
  total: number
  page: number
  limit: number
}

export interface PlatformStats {
  totalProperties: number
  activeProperties: number
  totalBookings: number
  bookingsThisMonth: number
  grossRevenuePaise: number
  grossRevenueThisMonthPaise: number
  totalPayoutsReleasedPaise: number
  totalTdsPaise: number
  activeAdmins: number
  totalOwners: number
  activeBookings: number
}

export interface PlatformSettings {
  id: string
  commissionPct: number
  tdsPct: number
  payoutDayOfWeek: number
  minBookingHours: number
  maxBookingHours: number
  cancellationWindowHours: number
  // ── M11: per-hour pricing with a full-day cap ──
  /** Longest stay, in days (default 7). */
  maxStayDays?: number
  hourlyRateMinPaise?: number
  hourlyRateMaxPaise?: number
  /** Full-day price must be at least this many times the hourly rate (Decimal, may arrive as a string). */
  dayToHourlyMinRatio?: number | string
  /** Unpaid app bookings under 24 h hold the room this long. */
  shortStayHoldMinutes?: number
  gstThresholdPaise?: number
  gstLowPct?: number | string
  gstHighPct?: number | string
  gstHourlyBasis?: GstHourlyBasis
  /** TCS (section 52) on app bookings at GST-registered hotels, percent of the price before GST. */
  tcsPct?: number | string
  /** GST on EzyHotels' commission to the hotel, percent. */
  commissionGstPct?: number | string
  walkInCommissionPct?: number | string
  /** Festival prices: the most a festival price may be above normal (percent). */
  festivalMaxRaisePct?: number
  /** Festival prices: the ready-made increases owners pick from. */
  festivalPresetPercents?: number[]
  updatedAt: string
  updatedBy: string | null
}

/** Which amount the GST threshold is tested against for stays under 24 h (CA to confirm). */
export type GstHourlyBasis = 'room_day_price' | 'charged_amount'

export interface CreateAdminPayload {
  name: string
  phone: string
  email: string
}

export interface UpdateSettingsPayload {
  commissionPct?: number
  payoutDayOfWeek?: number
  minBookingHours?: number
  maxBookingHours?: number
  cancellationWindowHours?: number
  maxStayDays?: number
  hourlyRateMinPaise?: number
  hourlyRateMaxPaise?: number
  dayToHourlyMinRatio?: number
  shortStayHoldMinutes?: number
  gstThresholdPaise?: number
  gstLowPct?: number
  gstHighPct?: number
  gstHourlyBasis?: GstHourlyBasis
  tcsPct?: number
  commissionGstPct?: number
  walkInCommissionPct?: number
  festivalMaxRaisePct?: number
  festivalPresetPercents?: number[]
}

/** A festival every hotel can switch on. Dates are IST, YYYY-MM-DD, both included. */
export interface FestivalDate {
  id: string
  key: string
  name: string
  startsOn: string
  endsOn: string
  isActive: boolean
}

export interface FestivalDateInput {
  name?: string
  startsOn?: string
  endsOn?: string
  isActive?: boolean
}

const BASE = '/super-admin'

export const superAdminApi = {
  getStats: (): Promise<PlatformStats> =>
    api.get<PlatformStats>(`${BASE}/stats`).then((r) => r.data),

  listAdmins: (page = 1, limit = 20): Promise<AdminListResult> =>
    api.get<AdminListResult>(`${BASE}/admins`, { params: { page, limit } }).then((r) => r.data),

  createAdmin: (payload: CreateAdminPayload): Promise<AdminUser> =>
    api.post<AdminUser>(`${BASE}/admins`, payload).then((r) => r.data),

  toggleStatus: (id: string, status: AdminStatus): Promise<AdminUser> =>
    api.patch<AdminUser>(`${BASE}/admins/${id}/status`, { status }).then((r) => r.data),

  getSettings: (): Promise<PlatformSettings> =>
    api.get<PlatformSettings>(`${BASE}/settings`).then((r) => r.data),

  updateSettings: (payload: UpdateSettingsPayload): Promise<PlatformSettings> =>
    api.patch<PlatformSettings>(`${BASE}/settings`, payload).then((r) => r.data),

  /** A hotel's own commission rate for app bookings; null = the platform default. */
  setHotelGst: (propertyId: string, gstRegistered: boolean): Promise<{ id: string; gstRegistered: boolean }> =>
    api.patch<{ id: string; gstRegistered: boolean }>(`${BASE}/properties/${propertyId}/gst`, { gstRegistered }).then((r) => r.data),
  setHotelCommission: (propertyId: string, commissionPct: number | null): Promise<{ id: string; commissionPct: number | null }> =>
    api.patch<{ id: string; commissionPct: number | null }>(`${BASE}/properties/${propertyId}/commission`, { commissionPct }).then((r) => r.data),

  listFestivalDates: (): Promise<FestivalDate[]> =>
    api.get<FestivalDate[]>(`${BASE}/festival-dates`).then((r) => r.data),

  createFestivalDate: (body: Required<Pick<FestivalDateInput, 'name' | 'startsOn' | 'endsOn'>>): Promise<FestivalDate> =>
    api.post<FestivalDate>(`${BASE}/festival-dates`, body).then((r) => r.data),

  updateFestivalDate: (id: string, body: FestivalDateInput): Promise<FestivalDate> =>
    api.patch<FestivalDate>(`${BASE}/festival-dates/${id}`, body).then((r) => r.data),

  removeFestivalDate: (id: string): Promise<void> =>
    api.delete(`${BASE}/festival-dates/${id}`).then(() => undefined),
}
