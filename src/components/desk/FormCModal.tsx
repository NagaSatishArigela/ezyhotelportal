import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { deskApi } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { validateFormCRef } from '@/lib/desk/validation'
import { DeskDialog, Field, deskInputClass } from './DeskUi'

export interface FormCTarget {
  bookingId?: string
  bookingRef: string
  guestName: string | null
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  target: FormCTarget
}

export function FormCModal({ open, onOpenChange, propertyId, target }: Props) {
  const qc = useQueryClient()
  const [ref, setRef] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (open) { setRef(''); setError(null) } }, [open, target.bookingRef])

  const m = useMutation({
    mutationFn: async (formCRef: string) => {
      let id = target.bookingId
      if (!id) {
        // Guest register rows carry the booking ref; look the id up.
        const hits = await deskApi.search(propertyId, target.bookingRef)
        id = hits.find((b) => b.bookingRef === target.bookingRef)?.id
        if (!id) throw new Error(`Booking ${target.bookingRef} was not found. Open it from Bookings and try again.`)
      }
      return deskApi.recordFormC(propertyId, id, formCRef)
    },
    onSuccess: () => {
      refreshPropertyViews(qc, propertyId)
      toast.success('Form C recorded')
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Form C for ${target.guestName ?? target.bookingRef}`}
      description="File Form C on the FRRO / Indian FRRO portal, then record the reference number here."
      error={error}
      confirmLabel="Save"
      busy={m.isPending}
      onConfirm={() => {
        const err = validateFormCRef(ref)
        setError(err)
        if (!err) m.mutate(ref.trim().toUpperCase())
      }}
    >
      <Field label="Form C reference number">
        <Input className={deskInputClass} autoFocus autoComplete="off" value={ref} onChange={(e) => { setRef(e.target.value); setError(null) }} />
      </Field>
    </DeskDialog>
  )
}
