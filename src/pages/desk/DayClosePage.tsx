import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { DeskDialog, Panel, deskInputClass } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type DayClosePreview } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { downloadCsv, toCsv } from '@/lib/desk/csv'
import { inr } from '@/lib/desk/labels'
import { addDays, formatISTDay, formatISTTime, istDateString, istToISO } from '@/lib/ist'
import { cn } from '@/lib/utils'

function rowsOf(p: DayClosePreview): { k: string; v: string; alert?: boolean }[] {
  const t = p.totals
  const rows: { k: string; v: string; alert?: boolean }[] = [
    { k: 'Checked in', v: String(t.checkIns) },
    { k: 'Checked out', v: String(t.checkOuts) },
    { k: 'Walk-ins', v: String(t.walkIns) },
    { k: 'No-shows', v: String(t.noShows) },
    { k: 'Cancelled', v: String(t.cancellations) },
    { k: 'Still in house', v: String(p.openItems.inHouse) },
    { k: 'Overdue now', v: String(p.openItems.overdue), alert: p.openItems.overdue > 0 },
    { k: 'Form C pending', v: String(p.openItems.formCPending), alert: p.openItems.formCPending > 0 },
    { k: 'Cash at desk', v: inr(t.deskCashPaise) },
    { k: 'Hotel UPI at desk', v: inr(t.deskUpiPaise) },
    { k: 'Hotel card at desk', v: inr(t.deskCardPaise) },
  ]
  if (t.appRevenuePaise != null) rows.push({ k: 'Collected in app (incl. GST)', v: inr(t.appRevenuePaise) })
  return rows
}

export function DayClosePage() {
  const { propertyId } = useActiveProperty()
  const qc = useQueryClient()
  const [date, setDate] = useState(() => istDateString())
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: deskKeys.dayClose(propertyId, date),
    queryFn: () => deskApi.dayClose(propertyId as string, date),
    enabled: !!propertyId,
  })
  const close = useMutation({
    mutationFn: () => deskApi.closeDay(propertyId as string, date),
    onSuccess: () => {
      refreshPropertyViews(qc, propertyId)
      setConfirm(false)
      toast.success('Day closed')
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>

  const dayLabel = formatISTDay(istToISO(date, '12:00'))
  const rows = data ? rowsOf(data) : []
  const warn = data ? [
    data.openItems.overdue ? `${data.openItems.overdue} overdue check-out` : '',
    data.openItems.formCPending ? `${data.openItems.formCPending} Form C pending` : '',
  ].filter(Boolean).join(' · ') : ''

  return (
    <Panel className="flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-navy-900">Day report · {dayLabel}</h2>
        <div className="desk-noprint flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
            Date
            <Input type="date" className={cn(deskInputClass, 'w-[170px]')} value={date} max={istDateString()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          <Button type="button" variant="outline" disabled={!data} onClick={() => data && downloadCsv(`day-close-${date}.csv`, toCsv([['Item', 'Value'], ...rows.map((r) => [r.k, r.v])]))}>
            Export CSV
          </Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      {isLoading && <div className="h-48 animate-pulse rounded-lg bg-navy-50" />}
      {isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(loadError, 'Could not load the day report.')}</p>}

      {data && (
        <>
          <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.k} className="flex items-center justify-between border-t border-border py-2.5">
                <dt className="text-sm text-navy-700">{r.k}</dt>
                <dd className={cn('m-0 text-sm font-bold', r.alert ? 'text-error-700' : 'text-navy-900')}>{r.v}</dd>
              </div>
            ))}
          </dl>

          {data.closed ? (
            <p className="rounded-[10px] bg-success-50 px-4 py-3 text-sm font-semibold text-success-700">
              ✓ Closed{data.closedAt ? ` at ${formatISTTime(data.closedAt)}` : ''}{data.closedBy ? ` by ${data.closedBy}` : ''}
            </p>
          ) : date < addDays(istDateString(), -1) ? (
            <p className="desk-noprint text-sm text-navy-600">Only today and yesterday can be closed. You can still read this day's report.</p>
          ) : (
            <div className="desk-noprint flex flex-col gap-2">
              {warn && <p className="rounded-[10px] bg-warning-50 px-4 py-2.5 text-sm font-semibold text-warning-800">Before closing: {warn}</p>}
              <Button type="button" className="self-start bg-navy-900 hover:bg-navy-800" onClick={() => { setError(null); setConfirm(true) }}>
                Close the day
              </Button>
            </div>
          )}
        </>
      )}

      <DeskDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Close the day?"
        description="The day is marked closed with these totals. Bookings stay editable."
        error={error}
        confirmLabel="Close day"
        confirmTone="dark"
        busy={close.isPending}
        onConfirm={() => close.mutate()}
      />
    </Panel>
  )
}
