import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { deskApi, deskKeys, type DeskBooking, type DeskPaymentMethod } from '@/lib/api/desk'
import { apiErrorMessage } from '@/lib/api-error'
import { hoursOptionLabel, inr, paymentMethodLabel, stayHourOptions } from '@/lib/desk/labels'
import { formatISTTimeSmart } from '@/lib/ist'
import { DeskDialog, Field, nativeSelectClass } from './DeskUi'
import { PaymentMethodFields } from './PaymentMethodFields'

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

  const maxMore = Math.max(1, 168 - (booking.durationHours || 0))
  const options = stayHourOptions(1, maxMore)

  const quote = useQuery({
    queryKey: [...deskKeys.booking(propertyId, booking.id), 'extend-quote', hours],
    queryFn: () => deskApi.extendQuote(propertyId, booking.id, hours),
    enabled: open,
    staleTime: 30_000,
    retry: false,
  })
  const q = quote.data
  const amount = q ? q.totalPaise ?? q.amountPaise ?? null : null
  const unavailable = q ? q.available === false : false

  const m = useMutation({
    mutationFn: () => deskApi.extend(propertyId, booking.id, hours, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: deskKeys.all(propertyId) })
      toast.success(`Stay extended by ${hoursOptionLabel(hours)}${amount != null ? ` · ${inr(amount)} by ${paymentMethodLabel(method)}` : ''}`)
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
        <select className={nativeSelectClass} value={hours} onChange={(e) => { setHours(Number(e.target.value)); setError(null) }}>
          {options.map((h) => <option key={h} value={h}>{hoursOptionLabel(h)}</option>)}
        </select>
      </Field>
      <div className="rounded-[10px] border border-border bg-navy-50 px-3 py-2.5 text-sm" aria-live="polite">
        {quote.isFetching && <span className="text-navy-600">Checking price and free rooms…</span>}
        {!quote.isFetching && q && unavailable && (
          <span className="font-semibold text-error-800">{q.message ?? 'The room is not free for that long. Try fewer hours.'}</span>
        )}
        {!quote.isFetching && q && !unavailable && (
          <span className="flex flex-col gap-0.5">
            <span>
              New check-out <b>{q.newCheckOutAt ? formatISTTimeSmart(q.newCheckOutAt) : '—'}</b>
            </span>
            <span>
              To collect <b className="text-navy-900">{amount != null ? inr(amount) : '—'}</b>
              {q.gstPaise != null && <span className="text-navy-600"> · incl. GST {inr(q.gstPaise)}</span>}
            </span>
          </span>
        )}
      </div>
      <PaymentMethodFields method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
    </DeskDialog>
  )
}
