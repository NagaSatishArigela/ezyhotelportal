import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { paiseText } from '@/lib/pricing-rules'
import { fmtDateIST } from '@/lib/ist'
import { ownerPayoutsApi, type OwnerPayoutSummary, type PayoutItemStatus } from '@/lib/api/ownerPayouts'
import { NoPropertyNotice, OwnerOnlyNotice, PageHeader, Panel, PanelTitle, StatusChip } from './owner-ui'

const STATUS: Record<PayoutItemStatus, { label: string; tone: 'green' | 'amber' | 'red' | 'grey' }> = {
  pending: { label: 'Processing', tone: 'amber' },
  on_hold: { label: 'On hold', tone: 'red' },
  released: { label: 'Paid', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
}

function period(item: OwnerPayoutSummary): string {
  const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
  return `${fmt(item.cycleStartAt)} – ${fmt(item.cycleEndAt)}`
}

function DetailDialog({ item, onClose }: { item: OwnerPayoutSummary | null; onClose: () => void }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-payout-detail', item?.id],
    queryFn: () => ownerPayoutsApi.detail(item!.id),
    enabled: !!item,
  })

  return (
    <Dialog open={!!item} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Payout {item?.batchRef}</DialogTitle>
          <DialogDescription>{item ? `Week of ${period(item)}` : ''}</DialogDescription>
        </DialogHeader>
        {isLoading ? <p role="status" className="py-8 text-center text-sm text-navy-500">Loading…</p>
          : isError || !data ? <p role="alert" className="py-8 text-center text-sm text-error-700">Could not load this payout.</p>
            : (
              <div className="space-y-4">
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3" data-testid="payout-lines">
                  <div className="rounded-[10px] bg-navy-50 p-3"><dt className="text-xs text-navy-600">After commission</dt><dd className="mt-1 font-bold text-navy-900">{paiseText(data.grossAmountPaise)}</dd></div>
                  {!!data.gstToHotelPaise && (
                    <div className="rounded-[10px] bg-navy-50 p-3"><dt className="text-xs text-navy-600">+ Guests' GST (you pay it)</dt><dd className="mt-1 font-bold text-navy-900">{paiseText(data.gstToHotelPaise)}</dd></div>
                  )}
                  {!!data.commissionGstPaise && (
                    <div className="rounded-[10px] bg-navy-50 p-3"><dt className="text-xs text-navy-600">− GST on commission</dt><dd className="mt-1 font-bold text-navy-900">{paiseText(data.commissionGstPaise)}</dd></div>
                  )}
                  {!!data.tcsPaise && (
                    <div className="rounded-[10px] bg-navy-50 p-3"><dt className="text-xs text-navy-600">− TCS (GST)</dt><dd className="mt-1 font-bold text-navy-900">{paiseText(data.tcsPaise)}</dd></div>
                  )}
                  <div className="rounded-[10px] bg-navy-50 p-3"><dt className="text-xs text-navy-600">− TDS</dt><dd className="mt-1 font-bold text-navy-900">{paiseText(data.tdsPaise)}</dd></div>
                  <div className="rounded-[10px] bg-primary-50 p-3"><dt className="text-xs text-primary-700">Net to you</dt><dd className="mt-1 font-bold text-primary-700">{paiseText(data.netAmountPaise)}</dd></div>
                </dl>
                {data.bankRef && <p className="text-sm text-navy-700">Bank reference: <span className="font-mono">{data.bankRef}</span></p>}
                {data.bookings.length > 0 && (
                  <div className="overflow-x-auto rounded-[10px] border border-border">
                    <table className="w-full text-left text-sm" data-testid="booking-breakdown-table">
                      <caption className="sr-only">Bookings in this payout</caption>
                      <thead className="bg-navy-50 text-xs font-bold uppercase tracking-wider text-navy-500">
                        <tr>
                          <th scope="col" className="px-3 py-2">Booking</th>
                          <th scope="col" className="px-3 py-2">After commission</th>
                          <th scope="col" className="px-3 py-2">TDS</th>
                          <th scope="col" className="px-3 py-2">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.bookings.map((b) => (
                          <tr key={b.bookingId}>
                            <td className="px-3 py-2 font-mono text-xs">{b.bookingId.slice(0, 8)}</td>
                            <td className="px-3 py-2">{paiseText(b.ownerGrossPaise)}</td>
                            <td className="px-3 py-2 text-navy-600">{paiseText(b.tdsPaise)}</td>
                            <td className="px-3 py-2 font-semibold">{paiseText(b.netPaise ?? b.ownerGrossPaise - b.tdsPaise)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" disabled aria-label="Download TDS certificate (coming soon)">
                    <Download size={14} aria-hidden /> TDS certificate
                  </Button>
                </div>
              </div>
            )}
      </DialogContent>
    </Dialog>
  )
}

export function OwnerPayoutsView() {
  const [detailItem, setDetailItem] = useState<OwnerPayoutSummary | null>(null)
  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-payouts'],
    queryFn: () => ownerPayoutsApi.list(),
  })

  if (isLoading) return <p role="status" className="py-12 text-center text-sm text-navy-500">Loading payouts…</p>
  if (isError) return <p role="alert" className="py-12 text-center text-sm text-error-700">Could not load payouts. Refresh the page to try again.</p>

  const items = data?.items ?? []
  const next = items.find((i) => i.status === 'pending')
  const upcomingPaise = items.filter((i) => i.status === 'pending').reduce((s, i) => s + i.netAmountPaise, 0)
  const releasedPaise = items.filter((i) => i.status === 'released').reduce((s, i) => s + i.netAmountPaise, 0)
  const tdsPaise = items.reduce((s, i) => s + i.tdsPaise, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Panel className="min-w-[260px] flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-navy-500">Upcoming settlement</p>
          <p className="mt-1 font-display text-[28px] font-bold text-navy-900">{items.length ? paiseText(upcomingPaise) : '—'}</p>
          <p className="text-sm text-navy-700">{next ? `Week of ${period(next)} · processing` : 'Nothing waiting to be paid'}</p>
        </Panel>
        <Panel className="min-w-[200px] flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-navy-500">Released (all time)</p>
          <p className="mt-1 font-display text-[22px] font-bold text-navy-900">{items.length ? paiseText(releasedPaise) : '—'}</p>
          <p className="text-sm text-navy-700">Net credited to your bank</p>
        </Panel>
        <Panel className="min-w-[200px] flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.05em] text-navy-500">TDS deducted (all time)</p>
          <p className="mt-1 font-display text-[22px] font-bold text-navy-900">{items.length ? paiseText(tdsPaise) : '—'}</p>
          <p className="text-sm text-navy-700">Shown in your tax report</p>
        </Panel>
      </div>

      <Panel aria-labelledby="weekly-payouts">
        <PanelTitle id="weekly-payouts">Weekly payouts</PanelTitle>
        <p className="mb-3 mt-1 text-[13px] text-navy-700">
          Net = guest room charges − EzyHotels commission − GST on the commission − TDS. If you are GST-registered,
          your guests' GST is added for you to pay, and 0.5% TCS is withheld (you can claim it in your GST return).
          If you aren't registered, EzyHotels pays the GST.
          Cash, UPI and card you take at the desk for walk-ins stays with you and isn't part of these payouts.
        </p>
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-navy-500">No payouts yet. They are made weekly after your first completed stay.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Weekly payouts</caption>
              <thead className="text-xs font-bold uppercase tracking-wider text-navy-500">
                <tr>
                  <th scope="col" className="py-2 pr-3">Week</th>
                  <th scope="col" className="py-2 pr-3">Bookings</th>
                  <th scope="col" className="py-2 pr-3">After commission</th>
                  <th scope="col" className="py-2 pr-3">TDS</th>
                  <th scope="col" className="py-2 pr-3">Net to you</th>
                  <th scope="col" className="py-2 pr-3">Status</th>
                  <th scope="col" className="py-2"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const st = STATUS[item.status] ?? { label: item.status, tone: 'grey' as const }
                  return (
                  <tr key={item.id} data-testid="payout-row">
                    <td className="py-3 pr-3">
                      <b className="text-navy-900">{period(item)}</b>
                      <div className="font-mono text-xs text-navy-500">{item.batchRef}</div>
                    </td>
                    <td className="py-3 pr-3">{item.bookingCount}</td>
                    <td className="py-3 pr-3">{paiseText(item.grossAmountPaise)}</td>
                    <td className="py-3 pr-3 text-navy-600">{paiseText(item.tdsPaise)}</td>
                    <td className="py-3 pr-3 font-bold text-navy-900">{paiseText(item.netAmountPaise)}</td>
                    <td className="py-3 pr-3">
                      <StatusChip tone={st.tone}>{st.label}</StatusChip>
                      {item.releasedAt && <div className="mt-0.5 text-xs text-navy-500">{fmtDateIST(item.releasedAt)}</div>}
                    </td>
                    <td className="py-3 text-right">
                      <Button variant="ghost" size="sm" className="text-[#9A3800] underline" onClick={() => setDetailItem(item)} data-testid="payout-detail-btn" aria-label={`Details for the week of ${period(item)}`}>
                        Details
                      </Button>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <DetailDialog item={detailItem} onClose={() => setDetailItem(null)} />
    </div>
  )
}

/** Route page: payouts are owner-only (server-enforced too). */
export function OwnerPayoutsPage() {
  const { propertyId, isOwner } = useActiveProperty()
  if (!propertyId) return <NoPropertyNotice />
  if (!isOwner) return <OwnerOnlyNotice what="payouts" />
  return (
    <div className="space-y-5">
      <PageHeader title="Payouts" subtitle="Weekly settlements to your bank account, with TDS." />
      <OwnerPayoutsView />
    </div>
  )
}
