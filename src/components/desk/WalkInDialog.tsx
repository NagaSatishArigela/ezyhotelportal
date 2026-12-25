import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { deskApi, deskKeys, type DeskPaymentMethod, type FreeRoomRow, type GuestIdType } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { INDIAN, OTHER_COUNTRY, hoursOptionLabel, inr, roomTypeLabel, stayHourOptions } from '@/lib/desk/labels'
import { cn } from '@/lib/utils'
import { normalisePhone, validateWalkIn, type InHouseRoom } from '@/lib/desk/validation'
import { DeskDialog, Field, deskInputClass, nativeSelectClass } from './DeskUi'
import { GuestIdFields } from './GuestIdFields'
import { nationalityValue } from '@/lib/desk/labels'
import { PaymentMethodFields } from './PaymentMethodFields'

interface WalkInForm {
  roomTypeId: string
  guestName: string
  guestPhone: string
  guestCount: string
  roomNumber: string
  idType: GuestIdType
  last4: string
  nationality: string
  country: string
  seen: boolean
}

const EMPTY: WalkInForm = {
  roomTypeId: '', guestName: '', guestPhone: '', guestCount: '1', roomNumber: '',
  idType: 'aadhaar', last4: '', nationality: INDIAN, country: '', seen: false,
}

/** Default when the hotel minimum can't be read: the platform default of 3 hours. */
export const DEFAULT_MIN_HOURS = 3
/** Longest stay the platform sells: 7 days. */
export const DEFAULT_MAX_HOURS = 168

export interface WalkInDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  inHouse: InHouseRoom[]
  /** Hotel minimum stay and longest stay from desk/today (`minBookingHours`, `maxStayHours`). */
  minHours?: number
  maxHours?: number
  /** The property's "require guest ID" setting (desk/today `requireGuestId`). */
  requireId?: boolean
}

export function WalkInDialog({ open, onOpenChange, propertyId, inHouse, minHours: minProp, maxHours: maxProp, requireId = true }: WalkInDialogProps) {
  const qc = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [method, setMethod] = useState<DeskPaymentMethod>('cash')
  const [reference, setReference] = useState('')
  const { register, handleSubmit, watch, setValue, reset } = useForm<WalkInForm>({ defaultValues: EMPTY })

  const [hours, setHours] = useState(minProp ?? DEFAULT_MIN_HOURS)

  useEffect(() => {
    if (open) { reset(EMPTY); setMethod('cash'); setReference(''); setError(null) }
  }, [open, reset])

  const free = useQuery({
    queryKey: deskKeys.freeRooms(propertyId, hours),
    queryFn: () => deskApi.freeRooms(propertyId, hours),
    enabled: open,
    refetchInterval: open ? 60_000 : false,
  })
  const rows: FreeRoomRow[] = free.data ?? []
  // The free-rooms rows carry the server's limits; desk/today gives them before the first answer.
  const minHours = rows[0]?.minHours ?? minProp ?? DEFAULT_MIN_HOURS
  const maxHours = rows[0]?.maxHours ?? maxProp ?? DEFAULT_MAX_HOURS
  const hourOptions = useMemo(() => stayHourOptions(minHours, maxHours), [minHours, maxHours])
  useEffect(() => {
    if (!hourOptions.includes(hours)) setHours(hourOptions[0] ?? DEFAULT_MIN_HOURS)
  }, [hourOptions, hours])

  const roomTypeId = watch('roomTypeId')
  const chosen = rows.find((r) => r.roomTypeId === roomTypeId) ?? null
  useEffect(() => {
    if (roomTypeId && free.data && !(chosen && chosen.available)) setValue('roomTypeId', '')
  }, [roomTypeId, chosen, free.data, setValue])

  const walkIn = useMutation({
    mutationFn: (f: WalkInForm) =>
      deskApi.walkIn(propertyId, {
        roomTypeId: f.roomTypeId,
        hours,
        guestName: f.guestName.trim(),
        guestPhone: normalisePhone(f.guestPhone),
        guestCount: Number(f.guestCount),
        guestIdType: f.idType,
        ...(f.last4 ? { guestIdLast4: f.last4 } : {}),
        nationality: nationalityValue(f.nationality, f.country),
        idSeen: f.seen,
        roomNumber: f.roomNumber.trim(),
        payment: { method, ...(reference.trim() ? { reference: reference.trim() } : {}) },
      }),
    onSuccess: (_b, f) => {
      refreshPropertyViews(qc, propertyId)
      toast.success(`${f.guestName.trim()} checked in to room ${f.roomNumber.trim()}`)
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err, 'Could not book the walk-in. Please try again.')),
  })

  const submit = handleSubmit((f) => {
    const err = validateWalkIn(f, { requireId, inHouse })
    setError(err)
    if (!err) walkIn.mutate(f)
  })

  const nationality = watch('nationality')
  const foreign = nationality !== INDIAN
  const quote = chosen?.quote ?? null

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="New walk-in"
      description="For a guest standing at the desk. They check in straight away."
      error={error}
      confirmLabel={quote ? `Check in · collect ${inr(quote.totalPaise)}` : 'Check in'}
      onConfirm={submit}
      busy={walkIn.isPending}
    >
      <Field label="How long">
        <select className={nativeSelectClass} value={hours} onChange={(e) => { setHours(Number(e.target.value)); setError(null) }}>
          {hourOptions.map((h) => <option key={h} value={h}>{hoursOptionLabel(h)}</option>)}
        </select>
      </Field>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-semibold text-navy-700">Room type free from now</legend>
        {free.isLoading && <p className="text-sm text-navy-600">Checking free rooms…</p>}
        {free.isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(free.error)}</p>}
        {!free.isLoading && rows.length === 0 && !free.isError && <p className="text-sm text-navy-600">No room types found.</p>}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {rows.map((r) => {
            const ok = r.available && r.free > 0
            const on = roomTypeId === r.roomTypeId
            return (
              <label
                key={r.roomTypeId}
                className={cn(
                  'flex cursor-pointer items-start justify-between gap-3 rounded-[12px] border px-3 py-2.5',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-600',
                  on ? 'border-primary-700 bg-primary-50' : 'border-border bg-white',
                  !ok && 'cursor-not-allowed opacity-60',
                )}
              >
                <span className="flex items-start gap-2">
                  <input type="radio" value={r.roomTypeId} disabled={!ok} className="mt-1 accent-primary-700" {...register('roomTypeId')} />
                  <span className="flex flex-col">
                    <b className="text-sm text-navy-900">{roomTypeLabel(r.type)}</b>
                    <span className={cn('text-xs font-semibold', ok ? 'text-success-600' : 'text-error-800')}>
                      {ok ? `${r.free} of ${r.sellable} free` : 'Not free for this long'}
                    </span>
                  </span>
                </span>
                {r.quote && (
                  <span className="flex flex-col items-end text-right">
                    <b className="text-sm text-navy-900">{inr(r.quote.totalPaise)}</b>
                    <span className="text-[11px] text-navy-600">{r.quote.capApplied ? 'Full-day price' : 'incl. GST'}</span>
                  </span>
                )}
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Guest name" className="sm:col-span-1">
          <Input className={deskInputClass} autoComplete="off" {...register('guestName')} />
        </Field>
        <Field label="Mobile number">
          <Input className={deskInputClass} type="tel" inputMode="tel" autoComplete="off" placeholder="98480 12345" {...register('guestPhone')} />
        </Field>
        <Field label="Guests">
          <Input className={deskInputClass} type="number" inputMode="numeric" min={1} {...register('guestCount')} />
        </Field>
        <Field label="Room number">
          <Input className={deskInputClass} autoComplete="off" placeholder="e.g. 104" {...register('roomNumber')} />
        </Field>
      </div>

      <GuestIdFields register={register} foreign={foreign} otherCountry={nationality === OTHER_COUNTRY} requireId={requireId} />

      <div className="rounded-[12px] border border-border bg-navy-50 px-3 py-2.5 text-sm" aria-live="polite" data-testid="walkin-price">
        {quote ? (
          <span className="flex flex-col gap-0.5">
            <span>
              Guest pays <b className="text-base text-navy-900">{inr(quote.totalPaise)}</b> for {hoursOptionLabel(quote.hours || hours)}
            </span>
            <span className="text-xs text-navy-600">
              Room {inr(quote.basePaise)} + GST {inr(quote.gstPaise)}
              {quote.capApplied ? ' · capped at the full-day price' : ''} · set by the hotel’s rates, the desk can’t change it
            </span>
          </span>
        ) : (
          <span className="text-navy-600">Pick a room type to see the price.</span>
        )}
      </div>

      <PaymentMethodFields method={method} onMethod={setMethod} reference={reference} onReference={setReference} />
    </DeskDialog>
  )
}
