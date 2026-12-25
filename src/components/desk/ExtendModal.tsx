import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { deskApi, deskKeys, type DeskBooking, type DeskPaymentMethod } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { hoursOptionLabel, inr, paymentMethodLabel, stayHourOptions } from '@/lib/desk/labels'
import { formatISTTimeSmart } from '@/lib/ist'
import { DeskDialog, Field, nativeSelectClass } from './DeskUi'
import { PaymentMethodFields } from './PaymentMethodFields'

/** Longest stay the platform sells (7 days). */
const MAX_STAY_HOURS = 168

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  booking: DeskBooking
}

/** Extra hours for an in-house guest: the server quotes the price, the desk takes the money. */
export function ExtendModal({ open, onOpenChange, propertyId, booking }: Props) {
  const qc = useQueryClient()
  const [hours, setHours] = useState(1)
  const [method, setMethod] = useState<DeskPaymentMethod>('cash')
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (open) { setHours(1); setMethod('cash'); setReference(''); setError(null) } }, [open, booking.id])

  const quote = useQuery({
    queryKey: [...deskKeys.booking(propertyId, booking.id), 'extend-quote', hours],
    queryFn: () => deskApi.extendQuote(propertyId, booking.id, hours),
    enabled: open,
    staleTime: 30_000,
    retry: false,
    placeholderData: keepPreviousData,
  })
  // Only the answer for the hours picked now counts (the previous one stays while loading).
  const q = quote.data && quote.data.hoursAdded === hours ? quote.data : null

  // The server says how long the room stays free; until it answers allow up to the 7-day limit.
  const maxMore = quote.data?.maxHoursAvailable ?? Math.max(1, MAX_STAY_HOURS - (booking.durationHours || 0))
  const noRoom = quote.data?.maxHoursAvailable === 0
  const options = useMemo(() => stayHourOptions(1, Math.max(1, maxMore)), [maxMore])
  useEffect(() => {
    if (options.length && !options.includes(hours)) setHours(options[options.length - 1])
  }, [options, hours])

  const amount = q ? q.totalPaise : null
  const unavailable = noRoom || (q ? q.available === false : false)

  const m = useMutation({
    mutationFn: () => deskApi.extend(propertyId, booking.id, hours, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }),
    onSuccess: (res) => {
      refreshPropertyViews(qc, propertyId)
      const taken = res?.deskPayment?.amountPaise ?? res?.quote?.totalPaise ?? amount
      const added = res?.extension?.hoursAdded ?? hours
      toast.success(`Stay extended by ${hoursOptionLabel(added)}${taken != null ? ` · ${inr(taken)} by ${paymentMethodLabel(method)}` : ''}`)
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  const quoteError = quote.isError ? apiErrorMessage(quote.error) : null

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Extend ${booking.guestName ?? 'guest'}’s stay`}
      description={`Booked until ${formatISTTimeSmart(booking.checkOutAt)}${booking.roomNumber ? ` · room ${booking.roomNumber}` : ''}`}
      error={error ?? quoteError}
      confirmLabel={amount != null ? `Extend · collect ${inr(amount)}` : 'Extend'}
      busy={m.isPending}
      confirmDisabled={!q || unavailable || quote.isFetching}
      onConfirm={() => { setError(null); m.mutate() }}
    >
      <Field label="Extra time">
        <select
          className={nativeSelectClass}
          value={hours}
          disabled={noRoom}
          onChange={(e) => { setHours(Number(e.target.value)); setError(null) }}
        >
          {options.map((h) => <option key={h} value={h}>{hoursOptionLabel(h)}</option>)}
        </select>
      </Field>
      <div className="rounded-[10px] border border-border bg-navy-50 px-3 py-2.5 text-sm" aria-live="polite" data-testid="extend-quote">
        {quote.isFetching && !q && <span className="text-navy-600">Checking price and free rooms…</span>}
        {noRoom && <span className="font-semibold text-error-800">The room is booked right after this stay, so it can’t be extended.</span>}
        {!noRoom && q && unavailable && (
          <span className="font-semibold text-error-800">{q.message ?? 'The room is not free for that long. Try fewer hours.'}</span>
        )}
        {!noRoom && q && !unavailable && (
          <span className="flex flex-col gap-0.5">
            <span>
              New check-out <b>{formatISTTimeSmart(q.newCheckOutAt)}</b> · stay becomes {hoursOptionLabel(q.newTotalHours)}
            </span>
            <span>
              To collect <b className="text-navy-900">{inr(q.totalPaise)}</b>
              <span className="text-navy-600"> · room {inr(q.amountPaise)} + GST {inr(q.gstPaise)}</span>
            </span>
            <span className="text-xs text-navy-600">Free for up to {hoursOptionLabel(q.maxHoursAvailable)} more</span>
          </span>
        )}
      </div>
      <PaymentMethodFields method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
    </DeskDialog>
  )
}
