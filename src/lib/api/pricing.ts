import { api } from '../api'

/** One priced stay, as the server's PricingService quotes it (M11 contract). Money in paise. */
export interface Quote {
  hours: number
  fullDays: number
  extraHours: number
  basePaise: number
  capApplied: boolean
  label: 'hourly' | 'fullday'
  gstRatePct: number
  gstPaise: number
  totalPaise: number
  /** Only for the hotel's owner and EzyHotels admins. */
  commissionPct?: number
  commissionPaise?: number
  ownerEarningsPaise?: number
  capFromHours: number | null
}

export interface PricingPreviewRequest {
  hourlyRatePaise?: number
  fulldayRatePaise?: number
  /** At most 10 stay lengths. */
  hours: number[]
  minBookingHours?: number
}

export interface PricingPreviewResult {
  errors: string[]
  capFromHours: number | null
  quotes: Quote[]
}

/** GET /pricing/commission: the platform's cut of each app booking for this hotel. */
export interface CommissionRate {
  commissionPct: number
  defaultPct: number
  /** True when EzyHotels set this hotel's own rate. */
  isHotelRate: boolean
  walkInCommissionPct: number
}

export const pricingApi = {
  /** The super admin's default rate, or the hotel's own rate when one is set. */
  commission(propertyId?: string | null): Promise<CommissionRate> {
    return api.get<CommissionRate>('/pricing/commission', { params: propertyId ? { propertyId } : {} }).then((r) => r.data)
  },

  /** POST /pricing/preview — owner editor preview before saving (any logged-in role). */
  preview(body: PricingPreviewRequest): Promise<PricingPreviewResult> {
    return api.post<PricingPreviewResult>('/pricing/preview', body).then((r) => ({
      errors: Array.isArray(r.data?.errors) ? r.data.errors : [],
      capFromHours: r.data?.capFromHours ?? null,
      quotes: Array.isArray(r.data?.quotes) ? r.data.quotes : [],
    }))
  },
}
