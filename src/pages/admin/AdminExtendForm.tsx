import { useEffect, useId, useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { adminBookingsApi, type AdminBooking } from '@/lib/api/adminBookings'
import { apiErrorMessage } from '@/lib/api-error'
import { hoursOptionLabel, stayHourOptions } from '@/lib/desk/labels'
import { formatINR } from '@/lib/utils'

/** Longest stay the platform sells (7 days). */
const MAX_STAY_HOURS = 168
export const MIN_REASON_CHARS = 5

const rupees = (paise: number) => formatINR(Math.round(paise / 100))

interface Props {
  booking: Pick<AdminBooking, 'id' | 'bookingRef' | 'durationHours'>
  onClose: () => void
  onSuccess: () => void
}

/**
 * Admin "Extend booking": pick the extra hours, the server quotes the price
 * from the hotel's rates (per hour, capped at the full-day price), and the
 * reason goes to the audit log. There is no price field.
 */
export function AdminExtendForm({ booking, onClose, onSuccess }: Props) {
  const uid = useId()
  const [hours, setHours] = useState(1)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const quote = useQuery({
    queryKey: ['admin-booking-extend-quote', booking.id, hours],
    queryFn: () => adminBookingsApi.extendQuote(booking.id, hours),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  })
  const q = quote.data && quote.data.hoursAdded === hours ? quote.data : null

  // The server says how long the room is free; until then allow up to the 7-day limit.
  const maxMore = quote.data?.maxHoursAvailable ?? Math.max(1, MAX_STAY_HOURS - (booking.durationHours || 0))
  const options = useMemo(() => stayHourOptions(1, Math.max(1, maxMore)), [maxMore])
  useEffect(() => {
    if (options.length && !options.includes(hours)) setHours(options[options.length - 1])
  }, [options, hours])

  const reasonError = reason.trim().length < MIN_REASON_CHARS ? `Add a reason of at least ${MIN_REASON_CHARS} characters for the audit log.` : null
  const noRoom = quote.data?.maxHoursAvailable === 0

  const extend = useMutation({
    mutationFn: () => adminBookingsApi.extend(booking.id, { hours, reasonText: reason.trim() }),
    onSuccess: () => {
      toast.success(`Booking ${booking.bookingRef} extended by ${hoursOptionLabel(hours)}`)
      onSuccess()
      onClose()
    },
    onError: (err) => setError(apiErrorMessage(err, 'Could not extend the booking.')),
  })

  const quoteError = quote.isError ? apiErrorMessage(quote.error, 'Could not price this extension.') : null

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        setTouched(true)
        setError(null)
        if (reasonError || !q || noRoom) return
        extend.mutate()
      }}
    >
      <div>
        <label htmlFor={`${uid}-hours`} className="text-sm font-semibold text-navy-900">Extra time</label>
        <Select
          id={`${uid}-hours`}
          className="mt-1"
          value={hours}
          disabled={noRoom}
          onChange={(e) => { setHours(Number(e.target.value)); setError(null) }}
        >
          {options.map((h) => <option key={h} value={h}>{hoursOptionLabel(h)}</option>)}
        </Select>
      </div>

      <div className="rounded-[10px] border border-border bg-navy-50 px-3 py-2.5 text-sm" aria-live="polite" data-testid="admin-extend-quote">
        {quote.isFetching && !q && <span className="text-navy-600">Getting the price from the hotel’s rates…</span>}
        {quoteError && <span role="alert" className="font-semibold text-error-700">{quoteError}</span>}
        {noRoom && <span className="font-semibold text-error-700">The room is not free for any extra time.</span>}
        {q && !noRoom && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
            <dt className="text-navy-600">Room charge</dt><dd className="m-0 text-navy-900">{rupees(q.amountPaise)}</dd>
            <dt className="text-navy-600">GST ({q.gstRatePct}%)</dt><dd className="m-0 text-navy-900">{rupees(q.gstPaise)}</dd>
            <dt className="font-semibold text-navy-900">Guest pays</dt><dd className="m-0 font-semibold text-navy-900">{rupees(q.totalPaise)}</dd>
            <dt className="text-navy-600">Commission</dt><dd className="m-0 text-navy-900">{rupees(q.commissionPaise)}</dd>
            <dt className="text-navy-600">New length</dt><dd className="m-0 text-navy-900">{hoursOptionLabel(q.newTotalHours)}</dd>
            {q.capApplied && <dd className="col-span-2 m-0 text-xs text-navy-600">Capped at the full-day price.</dd>}
          </dl>
        )}
      </div>

      <div>
        <label htmlFor={`${uid}-reason`} className="text-sm font-semibold text-navy-900">Reason (required)</label>
        <Textarea
          id={`${uid}-reason`}
          className="mt-1"
          maxLength={500}
          value={reason}
          aria-invalid={touched && !!reasonError}
          aria-describedby={touched && reasonError ? `${uid}-reason-error` : undefined}
          placeholder="Why is the stay being extended?"
          onChange={(e) => setReason(e.target.value)}
        />
        {touched && reasonError && <p id={`${uid}-reason-error`} className="mt-1 text-xs text-error-600">{reasonError}</p>}
      </div>

      {error && <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm font-semibold text-error-700">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={extend.isPending} disabled={!q || noRoom || quote.isFetching}>
          {q ? `Extend · ${rupees(q.totalPaise)}` : 'Extend booking'}
        </Button>
      </div>
    </form>
  )
}
