import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Textarea } from '@/components/ui/textarea'
import { deskApi, type DeskBooking } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { inr } from '@/lib/desk/labels'
import { validateReason } from '@/lib/desk/validation'
import { DeskDialog, Field } from './DeskUi'

export type ReasonAct = 'noshow' | 'reinstate' | 'cancel'

function copy(act: ReasonAct, b: DeskBooking) {
  const guest = b.guestName ?? 'this guest'
  if (act === 'noshow') {
    return { title: `Mark ${guest} as no-show?`, body: 'The room is released for sale. The guest is not refunded.', yes: 'Mark no-show', need: false, done: `${guest} marked as no-show` }
  }
  if (act === 'reinstate') {
    return { title: `Reinstate ${guest}?`, body: 'Only if the guest has arrived. The owner is notified.', yes: 'Reinstate', need: true, done: `${guest} reinstated — check them in now` }
  }
  const walkIn = b.source === 'walk_in'
  // Managers may not see amounts (the owner hides revenue): say "the full amount" then.
  const amount = b.totalAmountPaise != null ? inr(b.totalAmountPaise) : null
  return {
    title: `Cancel and refund ${guest}?`,
    body: walkIn
      ? `This walk-in is cancelled and its desk payment${amount ? ` of ${amount}` : ''} is reversed in the books. Hand the money back to the guest at the desk.`
      : `A full refund${amount ? ` of ${amount}` : ''} goes back to the original payment method in 5–7 days.`,
    yes: 'Cancel and refund',
    need: true,
    done: `${guest} cancelled · refund started`,
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  booking: DeskBooking
  act: ReasonAct
}

export function ReasonModal({ open, onOpenChange, propertyId, booking, act }: Props) {
  const qc = useQueryClient()
  const [why, setWhy] = useState('')
  const [error, setError] = useState<string | null>(null)
  const c = copy(act, booking)

  useEffect(() => { if (open) { setWhy(''); setError(null) } }, [open, act, booking.id])

  const m = useMutation({
    mutationFn: (reason: string) =>
      act === 'noshow'
        ? deskApi.noShow(propertyId, booking.id, reason || undefined)
        : act === 'reinstate'
          ? deskApi.reinstate(propertyId, booking.id, reason)
          : deskApi.cancel(propertyId, booking.id, reason),
    onSuccess: () => {
      refreshPropertyViews(qc, propertyId)
      toast.success(c.done)
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={c.title}
      description={c.body}
      error={error}
      confirmLabel={c.yes}
      confirmTone={act === 'reinstate' ? 'brand' : 'danger'}
      busy={m.isPending}
      onConfirm={() => {
        const err = validateReason(why, c.need)
        setError(err)
        if (!err) m.mutate(why.trim())
      }}
    >
      <Field label={c.need ? 'Reason (required)' : 'Note (optional)'}>
        <Textarea rows={3} className="text-sm" value={why} onChange={(e) => { setWhy(e.target.value); setError(null) }} />
      </Field>
    </DeskDialog>
  )
}
