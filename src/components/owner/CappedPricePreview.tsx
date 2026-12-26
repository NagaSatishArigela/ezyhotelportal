import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { pricingApi } from '@/lib/api/pricing'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import {
  PREVIEW_HOURS,
  capFromHours,
  capSentence,
  paiseFromRupees,
  paiseText,
  stayLabel,
} from '@/lib/pricing-rules'
import { cn } from '@/lib/utils'

interface CappedPricePreviewProps {
  /** Rupees; null = not set. */
  hourlyRupees: number | null
  fulldayRupees: number | null
  minBookingHours?: number
  /** False while the owner's numbers fail the live checks: no request is sent. */
  valid: boolean
  className?: string
  /** Prefix for test ids / headings when several previews are on one page. */
  idPrefix?: string
}

/**
 * Live preview of 3 h / 6 h / 12 h / 24 h prices with the full-day cap,
 * quoted by the server (POST /pricing/preview, debounced) so the owner sees
 * exactly what guests will pay, the GST and their earnings after commission.
 */
export function CappedPricePreview({
  hourlyRupees, fulldayRupees, minBookingHours, valid, className, idPrefix = 'price-preview',
}: CappedPricePreviewProps) {
  const hasHourly = hourlyRupees != null
  const hasDay = fulldayRupees != null
  const request = {
    hourlyRatePaise: paiseFromRupees(hourlyRupees),
    fulldayRatePaise: paiseFromRupees(fulldayRupees),
    hours: [...PREVIEW_HOURS],
    minBookingHours,
  }
  const key = JSON.stringify(request)
  const debouncedKey = useDebouncedValue(key, 400)
  const canAsk = valid && (hasHourly || hasDay)
  const settled = debouncedKey === key

  const { data, isError, isFetching } = useQuery({
    queryKey: ['pricing-preview', debouncedKey],
    queryFn: () => pricingApi.preview(JSON.parse(debouncedKey) as typeof request),
    enabled: canAsk && settled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: 1,
  })

  const cap = data && settled ? data.capFromHours : capFromHours(hourlyRupees, fulldayRupees)
  // The server leaves commission out for managers and staff.
  const showEarnings = !!data?.quotes.some((q) => q.ownerEarningsPaise != null)
  const headingId = `${idPrefix}-heading`

  return (
    <section
      aria-labelledby={headingId}
      className={cn('rounded-[12px] border border-border bg-navy-50/60 p-4', className)}
      data-testid={idPrefix}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className="font-display text-sm font-bold text-navy-900">What guests pay</h3>
        {isFetching && canAsk && <span className="text-xs text-navy-500" role="status">Updating…</span>}
      </div>
      <p className="mt-1 text-sm font-semibold text-primary-700" data-testid={`${idPrefix}-cap`}>
        {capSentence(cap, hasDay, hasHourly)}
      </p>

      {!canAsk ? (
        <p className="mt-3 text-sm text-navy-500">Fix the prices above to see what each stay costs.</p>
      ) : isError ? (
        <p className="mt-3 text-sm text-error-700" role="alert">
          The price preview didn't load. Your prices are still checked when you save.
        </p>
      ) : data && data.errors.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-error-700" role="alert">
          {data.errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      ) : !data ? (
        <p className="mt-3 text-sm text-navy-500" role="status">Working out prices…</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <caption className="sr-only">Prices for 3, 6, 12 and 24 hour stays with the full-day cap applied</caption>
            <thead className="text-xs font-bold uppercase tracking-wider text-navy-500">
              <tr>
                <th scope="col" className="py-2 pr-3">Stay</th>
                <th scope="col" className="py-2 pr-3">Room price</th>
                <th scope="col" className="py-2 pr-3">Guest pays</th>
                {showEarnings && <th scope="col" className="py-2">You earn</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.quotes.map((q) => (
                <tr key={q.hours} data-testid={`${idPrefix}-row-${q.hours}`}>
                  <th scope="row" className="py-2 pr-3 font-semibold text-navy-900">
                    {stayLabel(q.hours)}
                    {q.capApplied && (
                      <span className="ml-2 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold text-primary-700">
                        full-day price
                      </span>
                    )}
                  </th>
                  <td className="py-2 pr-3 text-navy-900">{paiseText(q.basePaise)}</td>
                  <td className="py-2 pr-3">
                    <span className="font-semibold text-navy-900">{paiseText(q.totalPaise)}</span>
                    <span className="block text-xs text-navy-500">incl. {Number(q.gstRatePct)}% GST</span>
                  </td>
                  {showEarnings && (
                    <td className="py-2">
                      <span className="font-semibold text-success-700">{paiseText(q.ownerEarningsPaise ?? 0)}</span>
                      <span className="block text-xs text-navy-500">after {Number(q.commissionPct)}% commission</span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
