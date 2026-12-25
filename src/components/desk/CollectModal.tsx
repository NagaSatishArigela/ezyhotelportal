import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { deskApi, type DeskBooking, type DeskPaymentMethod } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { inr, paymentMethodLabel } from '@/lib/desk/labels'
import { DeskDialog } from './DeskUi'
import { PaymentMethodFields } from './PaymentMethodFields'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  booking: DeskBooking
}

/** Take the amount still due on a booking (amountDuePaise). The server sets the amount; the desk only picks how it was paid. */
export function CollectModal({ open, onOpenChange, propertyId, booking }: Props) {
  const qc = useQueryClient()
  const [method, setMethod] = useState<DeskPaymentMethod>('cash')
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)
  const due = booking.amountDuePaise ?? 0

  useEffect(() => { if (open) { setMethod('cash'); setReference(''); setError(null) } }, [open, booking.id])

  const m = useMutation({
    mutationFn: () => deskApi.collect(propertyId, booking.id, { method, ...(reference.trim() ? { reference: reference.trim() } : {}) }),
    onSuccess: (res) => {
      refreshPropertyViews(qc, propertyId)
      toast.success(`Collected ${inr(res?.deskPayment?.amountPaise ?? due)} by ${paymentMethodLabel(method)} from ${booking.guestName ?? 'the guest'}`)
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err, 'Could not record the payment. Please try again.')),
  })

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Collect from ${booking.guestName ?? 'guest'}`}
      description={`${booking.bookingRef}${booking.roomNumber ? ` · room ${booking.roomNumber}` : ''}`}
      error={error}
      confirmLabel={`Collect ${inr(due)}`}
      busy={m.isPending}
      confirmDisabled={due <= 0}
      onConfirm={() => { setError(null); m.mutate() }}
    >
      <p className="rounded-[10px] border border-border bg-navy-50 px-3 py-2.5 text-sm" data-testid="collect-amount">
        Amount due <b className="text-base text-navy-900">{inr(due)}</b>
        <span className="block text-xs text-navy-600">Set by the booking, the desk can’t change it.</span>
      </p>
      <PaymentMethodFields method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
    </DeskDialog>
  )
}
