import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Input } from '@/components/ui/input'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useNow } from '@/hooks/useNow'
import { useDeskActions } from '@/components/desk/DeskActions'
import { ActionButton, Panel, StatusPill, WalkInBadge, deskInputClass, nativeSelectClass } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type BookingSource, type DeskBooking } from '@/lib/api/desk'
import { apiErrorMessage } from '@/lib/api-error'
import { inr, maskedPhone, paymentMethodLabel, roomTypeLabel } from '@/lib/desk/labels'
import { isDue, isPaid, nextAction } from '@/lib/desk/status'
import { formatISTTime, istDateString, stayLabel } from '@/lib/ist'
import { cn } from '@/lib/utils'

type TabKey = 'all' | 'up' | 'in' | 'done' | 'x'
const TABS: { key: TabKey; label: string; test: (b: DeskBooking) => boolean }[] = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'up', label: 'Upcoming', test: (b) => isDue(b) },
  { key: 'in', label: 'In house', test: (b) => b.status === 'checked_in' },
  { key: 'done', label: 'Checked out', test: (b) => b.status === 'completed' },
  { key: 'x', label: 'No-show & cancelled', test: (b) => b.status === 'no_show' || b.status === 'cancelled' || b.status === 'voided' },
]
const PAGE_SIZE = 100

export function paymentLine(b: DeskBooking): string {
  if (b.source === 'walk_in') return b.paymentMethod ? `${paymentMethodLabel(b.paymentMethod)} at desk` : 'Paid at desk'
  if (b.paymentStatus === 'refunded') return 'Refunded'
  return isPaid(b) ? 'Paid in app' : 'Unpaid'
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id) }, [value, ms])
  return v
}

export function BookingsPage() {
  const { propertyId } = useActiveProperty()
  const desk = useDeskActions()
  const now = useNow()
  const [date, setDate] = useState(() => istDateString())
  const [tab, setTab] = useState<TabKey>('all')
  const [source, setSource] = useState<BookingSource | ''>('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const term = useDebounced(q.trim(), 300)

  useEffect(() => { setPage(1) }, [date, source, term])

  const query = { date: term ? undefined : date, q: term || undefined, source: source || undefined, page, limit: PAGE_SIZE }
  const { data, isLoading, isError, error, isFetching } = useQuery({
    queryKey: deskKeys.bookings(propertyId, query),
    queryFn: () => deskApi.bookings(propertyId as string, query),
    enabled: !!propertyId,
    placeholderData: keepPreviousData,
  })

  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>

  const items = data?.items ?? []
  const def = TABS.find((t) => t.key === tab) ?? TABS[0]
  const list = items.filter(def.test).sort((a, b) => a.checkInAt.localeCompare(b.checkInAt))
  const pages = data ? Math.max(1, Math.ceil(data.total / (data.limit || PAGE_SIZE))) : 1

  return (
    <Panel className="flex flex-col gap-3 px-4 pb-3 pt-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          Date
          <Input type="date" className={cn(deskInputClass, 'w-[170px]')} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} disabled={!!term} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          Source
          <select className={cn(nativeSelectClass, 'w-[150px]')} value={source} onChange={(e) => setSource(e.target.value as BookingSource | '')}>
            <option value="">App and walk-in</option>
            <option value="app">App</option>
            <option value="walk_in">Walk-in</option>
          </select>
        </label>
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-[13px] font-semibold text-navy-700">
          Filter bookings
          <Input type="search" className={deskInputClass} placeholder="Name, booking ref, phone or room" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div role="tablist" aria-label="Booking status" className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map((t) => {
          const on = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={cn('min-h-12 border-b-[3px] px-2.5 text-sm font-semibold', on ? 'border-primary-700 text-navy-900' : 'border-transparent text-navy-700')}
            >
              {t.label}
              <span className="ml-1 rounded-full bg-navy-100 px-1.5 py-px text-xs text-navy-700">{items.filter(t.test).length}</span>
            </button>
          )
        })}
        <span className="ml-auto self-center text-[13px] text-navy-600" aria-live="polite">
          {isFetching ? 'Loading…' : `${list.length} booking${list.length === 1 ? '' : 's'}${term ? ' matching your search' : ''}`}
        </span>
      </div>

      {isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error, 'Could not load bookings.')}</p>}
      {isLoading && <div className="h-40 animate-pulse rounded-lg bg-navy-50" />}
      {!isLoading && !isError && list.length === 0 && <p className="py-8 text-center text-sm text-navy-600">No bookings match this filter.</p>}

      {list.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm md:min-w-[900px]">
            <thead className="hidden md:table-header-group">
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-navy-500">
                {['Booking', 'Guest', 'Room', 'Time', 'Stay', 'Payment', 'Total', 'Status', ''].map((h, i) => (
                  <th key={i} scope="col" className={cn('px-2 py-2.5', i === 8 && 'text-right')}>{h || <span className="sr-only">Action</span>}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((b) => {
                const a = nextAction(b, now)
                return (
                  <tr key={b.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-border py-3 md:table-row md:py-0">
                    <td className="md:px-2 md:py-2.5">
                      <Link to="/owner/bookings/$bookingId" params={{ bookingId: b.id }} className="font-mono text-[13px] font-semibold text-navy-900 underline decoration-navy-400 underline-offset-[3px]">
                        {b.bookingRef}
                      </Link>
                      {b.source === 'walk_in' && <WalkInBadge className="ml-1.5" />}
                    </td>
                    <td className="md:px-2 md:py-2.5">
                      <div className="font-semibold text-navy-900">{b.guestName ?? 'Guest'}</div>
                      <div className="text-xs text-navy-600">{maskedPhone(b.guestPhone)}</div>
                    </td>
                    <td className="text-navy-700 md:px-2 md:py-2.5">{roomTypeLabel(b.roomType, b.roomTypeName)}{b.roomNumber ? ` · ${b.roomNumber}` : ''}</td>
                    <td className="whitespace-nowrap font-mono text-[13px] text-navy-700 md:px-2 md:py-2.5">
                      {formatISTTime(b.checkInAt)} – {formatISTTime(b.checkOutAt)}
                    </td>
                    <td className="text-navy-700 md:px-2 md:py-2.5">{b.stayLabel ?? stayLabel(b.durationHours)}</td>
                    <td className={cn('text-[13px] md:px-2 md:py-2.5', paymentLine(b) === 'Unpaid' ? 'font-bold text-warning-800' : 'text-navy-700')}>{paymentLine(b)}</td>
                    <td className="font-semibold text-navy-900 md:px-2 md:py-2.5">{inr(b.totalAmountPaise)}</td>
                    <td className="md:px-2 md:py-2.5"><StatusPill booking={b} now={now} /></td>
                    <td className="col-span-2 md:px-2 md:py-2.5 md:text-right">
                      {a && a.kind !== 'wait' && (
                        <ActionButton tone={a.tone} onClick={() => desk.runNext(b)} aria-label={`${a.label}: ${b.guestName ?? b.bookingRef}`}>
                          {a.label}
                        </ActionButton>
                      )}
                      {a && a.kind === 'wait' && <span className="text-xs text-navy-600">{a.label}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button type="button" className="min-h-10 rounded-[8px] border border-border px-3 disabled:opacity-50" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-navy-700">Page {page} of {pages}</span>
          <button type="button" className="min-h-10 rounded-[8px] border border-border px-3 disabled:opacity-50" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </Panel>
  )
}
