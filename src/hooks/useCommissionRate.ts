import { useQuery } from '@tanstack/react-query'
import { pricingApi, type CommissionRate } from '@/lib/api/pricing'

/**
 * The commission EzyHotels keeps on app bookings for this hotel, from the
 * server: the super admin's default, or the hotel's own rate when one is set.
 * Null while it loads or if it can't be read.
 */
export function useCommissionRate(propertyId?: string | null): CommissionRate | null {
  const { data } = useQuery({
    queryKey: ['commission-rate', propertyId ?? null],
    queryFn: () => pricingApi.commission(propertyId),
    staleTime: 5 * 60_000,
    retry: 1,
  })
  return data ?? null
}

/** "12%", or "the platform" wording while unknown. */
export function commissionLabel(rate: CommissionRate | null): string {
  return rate ? `${Number(rate.commissionPct.toFixed(2))}%` : '—'
}
