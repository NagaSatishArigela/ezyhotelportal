import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { ownerDisputesApi, type OwnerDisputeListItem } from '@/lib/api/ownerDisputes'
import { apiErrorMessage } from '@/lib/api/ownerPath'
import type { DisputeCategory, DisputeStatus } from '@/lib/api/adminDisputes'
import { fmtDateTimeIST } from '@/lib/ist'
import { NoPropertyNotice, PageHeader, Panel, StatusChip } from './owner-ui'

const PAGE_LIMIT = 20

const CATEGORY_LABELS: Record<DisputeCategory, string> = {
  room_quality: 'Room quality',
  cleanliness: 'Cleanliness',
  amenities: 'Amenities',
  staff: 'Staff',
  safety: 'Safety',
  charges: 'Charges',
  other: 'Other',
}

const STATUS: Record<DisputeStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'grey' }> = {
  filed: { label: 'Filed', tone: 'amber' },
  under_review: { label: 'EzyHotels is reviewing', tone: 'amber' },
  awaiting_hotel_response: { label: 'Waiting for your response', tone: 'red' },
  resolved_guest: { label: 'Resolved – guest refunded', tone: 'grey' },
  resolved_hotel: { label: 'Resolved in your favour', tone: 'green' },
  resolved_partial: { label: 'Resolved – partial refund', tone: 'grey' },
  resolved_wallet_credit: { label: 'Resolved – wallet credit', tone: 'grey' },
  escalated: { label: 'Escalated', tone: 'red' },
  closed_no_response: { label: 'Closed – no response', tone: 'grey' },
}

/** "Respond by 26 Dec, 3:00 pm" and whether it has passed. */
function dueLine(d: OwnerDisputeListItem): { text: string; overdue: boolean } {
  if (!d.hotelResponseDeadline) return { text: 'Respond within 48 hours of the request.', overdue: false }
  const overdue = new Date(d.hotelResponseDeadline).getTime() < Date.now()
  return {
    text: overdue
      ? `The response time ended ${fmtDateTimeIST(d.hotelResponseDeadline)} (IST).`
      : `Respond by ${fmtDateTimeIST(d.hotelResponseDeadline)} (IST).`,
    overdue,
  }
}

const responseSchema = z.object({
  response: z.string().trim().min(1, 'Write your side of the story').max(2000, 'Keep it under 2,000 characters'),
  evidenceUrl1: z.string().url('Enter a valid link').optional().or(z.literal('')),
  evidenceUrl2: z.string().url('Enter a valid link').optional().or(z.literal('')),
})

function HotelResponseDialog({ dispute, onClose, onSuccess }: {
  dispute: OwnerDisputeListItem
  onClose: () => void
  onSuccess: () => void
}) {
  const form = useForm<z.infer<typeof responseSchema>>({
    resolver: zodResolver(responseSchema),
    defaultValues: { response: '', evidenceUrl1: '', evidenceUrl2: '' },
  })
  const due = dueLine(dispute)

  const mutation = useMutation({
    mutationFn: async (values: z.infer<typeof responseSchema>) => {
      const evidence = [values.evidenceUrl1, values.evidenceUrl2].filter((url): url is string => Boolean(url))
      return ownerDisputesApi.submitHotelResponse(dispute.id, {
        response: values.response,
        evidence: evidence.length > 0 ? evidence : undefined,
      })
    },
    onSuccess: () => {
      toast.success('Response submitted')
      onSuccess()
      onClose()
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not send your response.')),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Respond to dispute</DialogTitle>
          <DialogDescription>
            {dispute.disputeRef}{dispute.bookingRef ? ` · ${dispute.bookingRef}` : ''}. {due.text} EzyHotels support decides any refund.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <div>
            <label htmlFor="dispute-response" className="block text-sm font-semibold text-navy-900">Your response</label>
            <Textarea
              id="dispute-response"
              className="mt-1"
              rows={5}
              placeholder="e.g. Guest checked in at 2:05 PM and checked out at 8:10 PM (see booking history)."
              {...form.register('response')}
            />
            {form.formState.errors.response && <p role="alert" className="mt-1 text-xs text-error-700">{form.formState.errors.response.message}</p>}
          </div>
          <div>
            <label htmlFor="dispute-ev1" className="block text-sm font-semibold text-navy-900">Link to a photo or document (optional)</label>
            <Input id="dispute-ev1" className="mt-1" placeholder="https://..." {...form.register('evidenceUrl1')} />
            {form.formState.errors.evidenceUrl1 && <p role="alert" className="mt-1 text-xs text-error-700">{form.formState.errors.evidenceUrl1.message}</p>}
          </div>
          <div>
            <label htmlFor="dispute-ev2" className="block text-sm font-semibold text-navy-900">Another link (optional)</label>
            <Input id="dispute-ev2" className="mt-1" placeholder="https://..." {...form.register('evidenceUrl2')} />
            {form.formState.errors.evidenceUrl2 && <p role="alert" className="mt-1 text-xs text-error-700">{form.formState.errors.evidenceUrl2.message}</p>}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} className="bg-[#C74800] hover:bg-primary-700">Submit response</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function OwnerDisputesView() {
  const { propertyId } = useActiveProperty()
  const [page, setPage] = useState(1)
  const [responding, setResponding] = useState<OwnerDisputeListItem | null>(null)
  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-disputes-list', propertyId, page],
    queryFn: () => ownerDisputesApi.list(propertyId as string, page, PAGE_LIMIT),
    enabled: Boolean(propertyId),
  })

  if (!propertyId) return <NoPropertyNotice />

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT))
  // Disputes waiting for the hotel first, soonest deadline first.
  const sorted = [...items].sort((a, b) => {
    const wa = a.status === 'awaiting_hotel_response' ? 0 : 1
    const wb = b.status === 'awaiting_hotel_response' ? 0 : 1
    if (wa !== wb) return wa - wb
    return (a.hotelResponseDeadline ?? a.filedAt).localeCompare(b.hotelResponseDeadline ?? b.filedAt)
  })

  return (
    <div className="space-y-4">
      <PageHeader title="Disputes" subtitle="Guests raise disputes after a stay. You explain what happened; EzyHotels support decides any refund." />

      {isLoading ? <p role="status" className="text-sm text-navy-500">Loading disputes…</p>
        : isError ? <p role="alert" className="text-sm text-error-700">Could not load disputes. Refresh the page to try again.</p>
          : items.length === 0 ? <Panel className="text-center text-sm text-navy-600">No disputes have been filed for this property.</Panel>
            : sorted.map((d) => {
              const st = STATUS[d.status] ?? { label: d.status, tone: 'grey' as const }
              const waiting = d.status === 'awaiting_hotel_response'
              const due = dueLine(d)
              return (
                <article key={d.id} data-testid={`owner-dispute-row-${d.id}`} className="rounded-[14px] border border-border bg-white p-5 shadow-1">
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                    <b className="text-navy-900">{CATEGORY_LABELS[d.category] ?? d.category}</b>
                    <span className="font-mono text-[13px] text-navy-600">{d.disputeRef}{d.bookingRef ? ` · ${d.bookingRef}` : ''}</span>
                    <StatusChip tone={st.tone} className="ml-auto">{st.label}</StatusChip>
                  </div>
                  <p className="mt-1 text-[13px] text-navy-600">Filed {fmtDateTimeIST(d.filedAt)} (IST)</p>
                  {d.description && <p className="mt-2 text-[15px] text-navy-900">{d.description}</p>}
                  {d.hotelResponse && (
                    <div className="mt-2 rounded-[10px] bg-navy-50 px-3 py-2.5 text-sm"><b>Your response:</b> {d.hotelResponse}</div>
                  )}
                  {waiting && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <p className={due.overdue ? 'text-sm font-semibold text-error-700' : 'text-sm font-semibold text-[#92400E]'}>{due.text}</p>
                      <Button size="sm" onClick={() => setResponding(d)} className="bg-[#C74800] hover:bg-primary-700" disabled={due.overdue}>Respond</Button>
                    </div>
                  )}
                </article>
              )
            })}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-navy-600">
          <p>{total.toLocaleString('en-IN')} disputes · page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      )}

      {responding && (
        <HotelResponseDialog
          dispute={responding}
          onClose={() => setResponding(null)}
          onSuccess={() => queryClient.invalidateQueries({ queryKey: ['owner-disputes-list', propertyId] })}
        />
      )}
    </div>
  )
}
