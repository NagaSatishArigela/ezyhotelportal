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
  commissionPct: number
  commissionPaise: number
  ownerEarningsPaise: number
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

export const pricingApi = {
  /** POST /pricing/preview — owner editor preview before saving (any logged-in role). */
  preview(body: PricingPreviewRequest): Promise<PricingPreviewResult> {
    return api.post<PricingPreviewResult>('/pricing/preview', body).then((r) => ({
      errors: Array.isArray(r.data?.errors) ? r.data.errors : [],
      capFromHours: r.data?.capFromHours ?? null,
      quotes: Array.isArray(r.data?.quotes) ? r.data.quotes : [],
    }))
  },
}
