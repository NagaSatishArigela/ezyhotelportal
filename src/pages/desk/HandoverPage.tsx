import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useAuth } from '@/hooks/useAuth'
import { FormError, Panel, SectionLabel } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type Handover, type ShiftTotals } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { inr } from '@/lib/desk/labels'
import { formatISTDateTime, formatISTTime } from '@/lib/ist'

function Totals({ h }: { h: ShiftTotals }) {
  return (
    <p className="text-[13px] text-navy-700">
      Taken this shift: cash {inr(h.cashPaise)} · hotel UPI {inr(h.upiPaise)} · hotel card {inr(h.cardPaise)}
    </p>
  )
}

export function HandoverPage() {
  const { propertyId } = useActiveProperty()
  const { user } = useAuth()
  const qc = useQueryClient()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<Handover | null>(null)

  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: deskKeys.handover(propertyId),
    queryFn: () => deskApi.handover(propertyId as string),
    enabled: !!propertyId,
  })

  const ack = useMutation({
    mutationFn: (id: string) => deskApi.ackHandover(propertyId as string, id),
    onSuccess: () => { refreshPropertyViews(qc, propertyId); toast.success('Handover acknowledged') },
    onError: (err) => toast.error(apiErrorMessage(err)),
  })
  const save = useMutation({
    mutationFn: (text: string) => deskApi.saveHandover(propertyId as string, text),
    onSuccess: (h) => {
      setSaved(h)
      setDraft('')
      refreshPropertyViews(qc, propertyId)
      toast.success('Handover saved · next shift will see it on login')
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>
  if (isLoading) return <div className="h-64 animate-pulse rounded-xl bg-white" />
  if (isError) return <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(loadError, 'Could not load the handover.')}</p>

  const prev = data?.latest ?? null
  const mine = prev && prev.fromUserId === user?.id
  const acts = data?.myActions ?? []

  return (
    <div className="flex flex-wrap items-start gap-3.5">
      <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-3.5">
        <Panel aria-label="From the last shift" className="flex flex-col gap-2 p-5">
          <h2 className="font-display text-base font-semibold text-navy-900">From the last shift</h2>
          {!prev && <p className="text-sm text-navy-600">No handover note yet.</p>}
          {prev && (
            <>
              <p className="text-[13px] text-navy-600">{prev.fromName} · {formatISTDateTime(prev.createdAt)}</p>
              <p className="whitespace-pre-wrap text-sm text-navy-900">{prev.text}</p>
              <Totals h={prev} />
              {prev.acknowledgedAt ? (
                <p className="text-sm font-semibold text-success-600">
                  ✓ {prev.acknowledgedByUserId === user?.id ? 'You acknowledged this' : `Acknowledged by ${prev.acknowledgedByName ?? 'the next shift'}`} · {formatISTTime(prev.acknowledgedAt)}
                </p>
              ) : mine ? (
                <p className="text-sm text-navy-600">Waiting for the next shift to acknowledge.</p>
              ) : (
                <Button type="button" variant="outline" className="self-start" loading={ack.isPending} onClick={() => ack.mutate(prev.id)}>
                  Acknowledge
                </Button>
              )}
            </>
          )}
        </Panel>

        <Panel aria-label="Hand over to the next shift" className="flex flex-col gap-3 p-5">
          <h2 className="font-display text-base font-semibold text-navy-900">Hand over to the next shift</h2>
          {saved && (
            <div className="rounded-[10px] bg-success-50 px-3 py-2">
              <p className="text-sm text-navy-900"><b>Saved at {formatISTTime(saved.createdAt)}:</b> {saved.text}</p>
              <Totals h={saved} />
            </div>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-navy-700">
            Note for the next shift
            <Textarea
              rows={5}
              className="text-sm"
              maxLength={2000}
              value={draft}
              placeholder="Rooms with problems, guests to watch, Form C still to file, cash in the drawer…"
              onChange={(e) => { setDraft(e.target.value); setError(null) }}
            />
          </label>
          {data?.shiftTotals ? (
            <div className="rounded-[10px] border border-border bg-navy-50 px-3 py-2" data-testid="shift-totals">
              <p className="text-[13px] font-semibold text-navy-900">
                Running totals this shift{data.since ? ` · since ${formatISTDateTime(data.since)}` : ''}
              </p>
              <Totals h={data.shiftTotals} />
              <p className="text-xs text-navy-600">These totals are added to the handover automatically.</p>
            </div>
          ) : (
            <p className="text-xs text-navy-600">Cash, UPI and card totals for your shift are added automatically.</p>
          )}
          <FormError message={error} />
          <Button
            type="button"
            className="self-start bg-primary-700 hover:bg-primary-800"
            loading={save.isPending}
            onClick={() => {
              if (draft.trim().length < 5) { setError('Write a short note for the next shift first'); return }
              save.mutate(draft.trim())
            }}
          >
            Save handover
          </Button>
        </Panel>
      </div>

      <Panel aria-label="Your actions this shift" className="flex min-w-[280px] flex-[1_1_300px] flex-col gap-2 p-5">
        <h2 className="font-display text-base font-semibold text-navy-900">Your actions this shift</h2>
        {acts.length === 0 ? (
          <p className="text-sm text-navy-600">Nothing yet. Check-ins, check-outs and no-shows you do appear here.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {acts.map((x) => (
              <li key={x.id} className="text-sm text-navy-800">
                <span className="font-mono text-xs text-navy-600">{formatISTTime(x.createdAt)}</span> · {x.action.replace(/_/g, ' ')}
                {x.guestName ? ` · ${x.guestName}` : x.bookingRef ? ` · ${x.bookingRef}` : ''}
                {x.details ? <span className="text-navy-600"> · {x.details}</span> : null}
              </li>
            ))}
          </ul>
        )}
        <SectionLabel className="mt-2">Tip</SectionLabel>
        <p className="text-[13px] text-navy-700">Mention anything still open: overdue guests, unpaid bookings, Form C not filed.</p>
      </Panel>
    </div>
  )
}
