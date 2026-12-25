import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Textarea } from '@/components/ui/textarea'
import { deskApi, type DeskBooking, type NoteCategory } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { NOTE_CATEGORIES } from '@/lib/desk/labels'
import { validateNote } from '@/lib/desk/validation'
import { DeskDialog, Field, nativeSelectClass } from './DeskUi'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  booking: DeskBooking
}

export function NoteModal({ open, onOpenChange, propertyId, booking }: Props) {
  const qc = useQueryClient()
  const [cat, setCat] = useState<NoteCategory>('complaint')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (open) { setCat('complaint'); setText(''); setError(null) } }, [open, booking.id])

  const m = useMutation({
    mutationFn: () => deskApi.addNote(propertyId, booking.id, cat, text.trim()),
    onSuccess: () => {
      refreshPropertyViews(qc, propertyId)
      toast.success('Note added')
      onOpenChange(false)
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  return (
    <DeskDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Add a note to ${booking.guestName ?? 'this booking'}`}
      error={error}
      confirmLabel="Save note"
      busy={m.isPending}
      onConfirm={() => {
        const err = validateNote(text)
        setError(err)
        if (!err) m.mutate()
      }}
    >
      <Field label="Type">
        <select className={nativeSelectClass} value={cat} onChange={(e) => setCat(e.target.value as NoteCategory)}>
          {NOTE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </Field>
      <Field label="What happened">
        <Textarea rows={4} className="text-sm" maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); setError(null) }} />
      </Field>
    </DeskDialog>
  )
}
