import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { deskApi, type DeskBooking, type GuestIdType } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { INDIAN, OTHER_COUNTRY, inrOrDash, roomTypeLabel } from '@/lib/desk/labels'
import { isPaid } from '@/lib/desk/status'
import { formatISTTime } from '@/lib/ist'
import { validateCheckIn, type InHouseRoom } from '@/lib/desk/validation'
import { DeskDialog, Field, deskInputClass } from './DeskUi'
import { GuestIdFields } from './GuestIdFields'
import { nationalityValue } from '@/lib/desk/labels'

interface CheckInForm {
  roomNumber: string
  idType: GuestIdType
  last4: string
  nationality: string
  country: string
  adults: string
  seen: boolean
}

export interface CheckInModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  booking: DeskBooking
  qrCode?: string
  inHouse: InHouseRoom[]
  /** The property's "require guest ID" setting (desk/today `requireGuestId`). */
  requireId?: boolean
}

export function CheckInModal({ open, onOpenChange, propertyId, booking, qrCode, inHouse, requireId = true }: CheckInModalProps) {
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, watch, reset } = useForm<CheckInForm>({
    defaultValues: { roomNumber: '', idType: 'aadhaar', last4: '', nationality: INDIAN, country: '', adults: String(booking.guestCount || 1), seen: false },
  })

  useEffect(() => {
    if (open) {
      reset({ roomNumber: '', idType: 'aadhaar', last4: '', nationality: INDIAN, country: '', adults: String(booking.guestCount || 1), seen: false })
      setError(null)
    }
  }, [open, booking.id, booking.guestCount, reset])

  const checkIn = useMutation({
    mutationFn: (f: CheckInForm) =>
      deskApi.checkIn(propertyId, booking.id, {
        ...(qrCode ? { qrCode } : {}),
        roomNumber: f.roomNumber.trim(),
        guestIdType: f.idType,
        ...(f.last4 ? { guestIdLast4: f.last4 } : {}),
        nationality: nationalityValue(f.nationality, f.country),
        guestCount: Number(f.adults),
        idSeen: f.seen,
      }),
    onSuccess: (_res, f) => {
      refreshPropertyViews(qc, propertyId)
      toast.success(`${booking.guestName ?? 'Guest'} checked in to room ${f.roomNumber.trim()}`)
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err, 'Could not check the guest in. Please try again.')),
  })

  const nationality = watch('nationality')
  const foreign = nationality !== INDIAN
  const occupied = inHouse.filter((r) => r.roomNumber).map((r) => r.roomNumber)

  const submit = handleSubmit((f) => {
    const err = validateCheckIn(f, { bookedGuests: booking.guestCount || 1, requireId, inHouse })
    setError(err)
    if (!err) checkIn.mutate(f)
  })

  const sub = `${roomTypeLabel(booking.roomType, booking.roomTypeName)} · ${formatISTTime(booking.checkInAt)} – ${formatISTTime(booking.checkOutAt)} · ${
    isPaid(booking) ? (booking.totalAmountPaise != null ? `Paid ${inrOrDash(booking.totalAmountPaise)}` : 'Paid') : 'Unpaid'
  }`

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Check in ${booking.guestName ?? 'guest'}`}
      description={sub}
      error={error}
      confirmLabel="Check in"
      onConfirm={submit}
      busy={checkIn.isPending}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Room number" hint={occupied.length ? `Occupied: ${occupied.join(', ')}` : undefined}>
          <Input className={deskInputClass} autoComplete="off" autoFocus placeholder="e.g. 104" {...register('roomNumber')} />
        </Field>
        <Field label="Adults staying">
          <Input className={deskInputClass} type="number" inputMode="numeric" min={1} {...register('adults')} />
        </Field>
      </div>
      <GuestIdFields register={register} foreign={foreign} otherCountry={nationality === OTHER_COUNTRY} requireId={requireId} />
    </DeskDialog>
  )
}
