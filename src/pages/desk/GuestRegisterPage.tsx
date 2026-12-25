import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useDeskActions } from '@/components/desk/desk-actions-context'
import { CheckRow, Panel, WalkInBadge, deskInputClass } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type GuestRegisterRow } from '@/lib/api/desk'
import { apiErrorMessage } from '@/lib/api-error'
import { downloadCsv, toCsv } from '@/lib/desk/csv'
import { idTypeLabel } from '@/lib/desk/labels'
import { addDays, formatISTDateTime, istDateString } from '@/lib/ist'
import { cn } from '@/lib/utils'

function formCDueBy(r: GuestRegisterRow): string {
  if (!r.checkedInAt) return 'Form C due within 24 hours of check-in'
  return `Form C due by ${formatISTDateTime(new Date(new Date(r.checkedInAt).getTime() + 24 * 3_600_000))}`
}

export function GuestRegisterPage() {
  const { propertyId } = useActiveProperty()
  const desk = useDeskActions()
  const today = istDateString()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [dueOnly, setDueOnly] = useState(false)

  const { data, isLoading, isError, error } = useQuery({
    queryKey: deskKeys.register(propertyId, from, to),
    queryFn: () => deskApi.guestRegister(propertyId as string, from, to),
    enabled: !!propertyId && from <= to,
  })
  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>

  const all = data ?? []
  const rows = dueOnly ? all.filter((r) => r.formCStatus === 'pending') : all
  const pending = all.filter((r) => r.formCStatus === 'pending').length

  const exportCsv = () =>
    downloadCsv(
      `guest-register-${from}${to !== from ? `-to-${to}` : ''}.csv`,
      toCsv([
        ['Booking', 'Guest', 'Phone', 'ID type', 'ID', 'Nationality', 'Room', 'Check-in', 'Check-out', 'Form C', 'Source'],
        ...rows.map((r) => [
          r.bookingRef, r.guestName, r.guestPhone, idTypeLabel(r.guestIdType), r.guestIdMasked, r.nationality, r.roomNumber,
          r.checkedInAt ? formatISTDateTime(r.checkedInAt) : '', r.checkedOutAt ? formatISTDateTime(r.checkedOutAt) : 'In house',
          r.formCStatus === 'not_needed' ? 'N/A' : r.formCStatus === 'filed' ? r.formCRef : 'Pending', r.source === 'walk_in' ? 'Walk-in' : 'App',
        ]),
      ]),
    )

  return (
    <Panel className="flex flex-col gap-3 p-5">
      <div className="desk-noprint flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          From
          <Input type="date" className={cn(deskInputClass, 'w-[170px]')} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          To
          <Input type="date" className={cn(deskInputClass, 'w-[170px]')} value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
        <button type="button" className="min-h-11 px-1 text-sm font-semibold text-primary-800 underline" onClick={() => { setFrom(addDays(today, -6)); setTo(today) }}>
          Last 7 days
        </button>
        <div className="flex min-h-11 items-center">
          <CheckRow checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)}>
            Form C due only{pending ? ` (${pending})` : ''}
          </CheckRow>
        </div>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" disabled={rows.length === 0} onClick={exportCsv}>Export CSV</Button>
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <p className="text-[13px] text-navy-700" aria-live="polite">
        {isLoading ? 'Loading…' : `${rows.length} guest${rows.length === 1 ? '' : 's'} checked in`}
        {pending > 0 && <b className="text-error-700"> · {pending} Form C pending</b>}
      </p>
      {isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error, 'Could not load the guest register.')}</p>}
      {!isLoading && !isError && rows.length === 0 && <p className="py-8 text-center text-sm text-navy-600">No guests in this range.</p>}

      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-navy-500">
                {['Booking', 'Guest', 'Phone', 'ID', 'Nationality', 'Room', 'In', 'Out', 'Form C'].map((h) => (
                  <th key={h} scope="col" className="px-2 py-2.5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.bookingRef} className="border-t border-border align-middle">
                  <td className="px-2 py-2.5 font-mono text-[13px]">
                    {r.bookingRef}
                    {r.source === 'walk_in' && <WalkInBadge className="ml-1.5" />}
                  </td>
                  <td className="px-2 py-2.5 font-semibold text-navy-900">{r.guestName ?? '—'}</td>
                  <td className="px-2 py-2.5 text-navy-700">{r.guestPhone ? `+91 ${r.guestPhone}` : '—'}</td>
                  <td className="px-2 py-2.5 text-navy-700">{r.guestIdType ? `${idTypeLabel(r.guestIdType)} ${r.guestIdMasked ?? ''}` : '—'}</td>
                  <td className="px-2 py-2.5 text-navy-700">{r.nationality ?? '—'}</td>
                  <td className="px-2 py-2.5 text-navy-700">{r.roomNumber ?? '—'}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-navy-700">{r.checkedInAt ? formatISTDateTime(r.checkedInAt) : '—'}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-navy-700">{r.checkedOutAt ? formatISTDateTime(r.checkedOutAt) : 'In house'}</td>
                  <td className="px-2 py-2.5">
                    {r.formCStatus === 'not_needed' && <span className="text-navy-500">Not needed</span>}
                    {r.formCStatus === 'filed' && <span className="text-navy-700">Submitted · {r.formCRef}</span>}
                    {r.formCStatus === 'pending' && (
                      <span className="flex flex-col items-start gap-1">
                        <span className="text-xs font-bold text-error-700">{formCDueBy(r)}</span>
                        <button
                          type="button"
                          className="desk-noprint min-h-9 rounded-[8px] border border-navy-200 bg-white px-3 text-[13px] font-semibold text-navy-900 hover:bg-navy-50"
                          onClick={() => desk.recordFormC({ bookingId: r.bookingId, bookingRef: r.bookingRef, guestName: r.guestName })}
                        >
                          Record Form C
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
