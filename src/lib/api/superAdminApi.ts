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
  walkInCommissionPct?: number | string
  updatedAt: string
  updatedBy: string | null
}

/** Which amount the GST threshold is tested against for stays under 24 h (CA to confirm). */
export type GstHourlyBasis = 'room_day_price' | 'charged_amount'

export interface CreateAdminPayload {
  name: string
  phone: string
  email?: string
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
  walkInCommissionPct?: number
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
}
