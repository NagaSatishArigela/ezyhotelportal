import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { useDeskActions } from '@/components/desk/desk-actions-context'
import { ActionButton, Panel, SectionLabel, StatusPill, WalkInBadge } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type DeskToday, type Handover } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { ownerAnalyticsApi } from '@/lib/api/ownerAnalytics'
import { ownerDashboardApi } from '@/lib/api/ownerDashboard'
import { ownerPayoutsApi } from '@/lib/api/ownerPayouts'
import { apiErrorMessage } from '@/lib/api-error'
import { inr, paymentMethodLabel, roomTypeLabel } from '@/lib/desk/labels'
import { deskCan } from '@/lib/desk/allowed'
import { ATTENTION, buildQueue, queueTab, rowNote, type AttentionFilter, type QueueEvent, type QueueTab } from '@/lib/desk/queue'
import { isOverdue, isLate, isPaid, nextAction } from '@/lib/desk/status'
import { addDays, formatISTTime, istDateString, stayLabel } from '@/lib/ist'
import { cn } from '@/lib/utils'

const TABS: { key: QueueTab; label: string }[] = [
  { key: 'next', label: 'Next 2 hours' },
  { key: 'inhouse', label: 'In house' },
  { key: 'all', label: 'All' },
]

export function TodayPage() {
  const { propertyId } = useActiveProperty()
  const now = useNow()
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: deskKeys.today(propertyId),
    queryFn: () => deskApi.today(propertyId as string),
    enabled: !!propertyId,
    refetchInterval: 60_000,
  })

  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>
  if (isLoading) return <div className="h-64 animate-pulse rounded-xl bg-white" aria-label="Loading today" />
  if (isError || !data) {
    return (
      <Panel className="p-6">
        <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error, 'Could not load today’s desk.')}</p>
        <button type="button" onClick={() => refetch()} className="mt-3 text-sm font-semibold text-primary-800 underline">Try again</button>
      </Panel>
    )
  }
  return <TodayView propertyId={propertyId} today={data} now={now} />
}

function TodayView({ propertyId, today, now }: { propertyId: string; today: DeskToday; now: number }) {
  const { isOwner } = useActiveProperty()
  const [tab, setTab] = useState<QueueTab>('next')
  const [filter, setFilter] = useState<AttentionFilter | null>(null)
  const events = useMemo(() => buildQueue(today), [today])

  const chips = ATTENTION.map((a) => ({ ...a, n: events.filter((e) => a.test(e, now)).length })).filter((c) => c.n > 0 || c.key === filter)
  const active = filter ? ATTENTION.find((a) => a.key === filter) : null
  const rows = active ? queueTab(events.filter((e) => active.test(e, now)), 'all', now) : queueTab(events, tab, now)
  const counts: Record<QueueTab, number> = {
    next: queueTab(events, 'next', now).length,
    inhouse: queueTab(events, 'inhouse', now).length,
    all: events.length,
  }

  return (
    <div className="flex flex-col gap-3.5">
      <HandoverBanner propertyId={propertyId} latest={today.latestHandover} />
      <KpiStrip today={today} now={now} />
      {isOwner && <OwnerBand propertyId={propertyId} today={today} />}

      <div role="group" aria-label="Needs attention" className="flex flex-wrap items-center gap-2">
        <SectionLabel className="text-navy-700">Needs attention</SectionLabel>
        {chips.map((c) => {
          const on = filter === c.key
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(on ? null : c.key)}
              className={cn(
                'min-h-11 rounded-full border-[1.5px] px-4 text-[13px] font-semibold',
                c.tone === 'red'
                  ? on ? 'border-error-300 bg-error-800 text-white' : 'border-error-300 bg-error-50 text-error-800'
                  : on ? 'border-warning-300 bg-warning-800 text-white' : 'border-warning-300 bg-warning-50 text-warning-800',
              )}
            >
              {c.key === 'overdue' ? '⚠ ' : ''}{c.n} {c.n === 1 ? c.one : c.many}{on ? ' ✕' : ''}
            </button>
          )
        })}
        {chips.length === 0 && <span className="text-sm font-semibold text-success-600">All clear</span>}
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <Panel aria-label="Front desk queue" className="min-w-0 flex-[999_1_720px] px-4 pb-2.5 pt-1.5">
          <div role="tablist" aria-label="Queue" className="flex flex-wrap items-center gap-1 border-b border-border">
            {TABS.map((t) => {
              const on = !active && tab === t.key
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => { setTab(t.key); setFilter(null) }}
                  className={cn(
                    'min-h-12 border-b-[3px] px-2.5 text-sm font-semibold',
                    on ? 'border-primary-700 text-navy-900' : 'border-transparent text-navy-700 hover:text-navy-900',
                  )}
                >
                  {t.label}
                  <span className={cn('ml-1 rounded-full px-1.5 py-px text-xs', on ? 'bg-navy-900 text-white' : 'bg-navy-100 text-navy-700')}>
                    {counts[t.key]}
                  </span>
                </button>
              )
            })}
            {active && <span className="ml-auto text-[13px] text-navy-700">Filtered by attention item</span>}
          </div>
          <QueueTable rows={rows} now={now} />
        </Panel>

        <FreeNowCard today={today} />
      </div>
    </div>
  )
}

function QueueTable({ rows, now }: { rows: QueueEvent[]; now: number }) {
  const desk = useDeskActions()
  const { role } = useActiveProperty()
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-navy-600">Nothing here right now.</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm md:min-w-[720px]">
        <thead className="hidden md:table-header-group">
          <tr className="text-left text-xs font-semibold uppercase tracking-wider text-navy-500">
            <th scope="col" className="px-2 py-2.5">Time</th>
            <th scope="col" className="px-2 py-2.5">In/Out</th>
            <th scope="col" className="px-2 py-2.5">Guest</th>
            <th scope="col" className="px-2 py-2.5">Room</th>
            <th scope="col" className="px-2 py-2.5">Stay</th>
            <th scope="col" className="px-2 py-2.5">Payment</th>
            <th scope="col" className="px-2 py-2.5 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((ev) => {
            const b = ev.booking
            const note = rowNote(ev, now)
            const a = nextAction(b, now)
            const hot = (ev.kind === 'out' && isOverdue(b, now)) || (ev.kind === 'in' && isLate(b, now)) || b.status === 'no_show'
            const red = b.status === 'no_show' || isOverdue(b, now)
            return (
              <tr
                key={`${b.id}:${ev.kind}`}
                className={cn(
                  'grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-border py-3 md:table-row md:py-0',
                  hot && (red ? 'bg-error-50' : 'bg-warning-50'),
                )}
              >
                <td className="whitespace-nowrap md:px-2 md:py-2.5">
                  <div className="font-mono text-[13px]">{formatISTTime(ev.time)}</div>
                  <div
                    className={cn(
                      'text-xs',
                      note.tone === 'danger' && 'font-bold text-error-700',
                      note.tone === 'warn' && 'font-semibold text-warning-800',
                      note.tone === 'plain' && 'text-navy-700',
                    )}
                  >
                    {note.text}
                  </div>
                </td>
                <td className="md:px-2 md:py-2.5">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-bold',
                      ev.kind === 'in' ? 'bg-primary-50 text-primary-800' : 'bg-navy-100 text-navy-700',
                    )}
                  >
                    {ev.kind === 'in' ? '↓ In' : '↑ Out'}
                  </span>
                </td>
                <td className="md:px-2 md:py-2.5">
                  <Link
                    to="/owner/bookings/$bookingId"
                    params={{ bookingId: b.id }}
                    className="font-semibold text-navy-900 underline decoration-navy-400 underline-offset-[3px]"
                  >
                    {b.guestName ?? 'Guest'}
                  </Link>
                  <div className="flex items-center gap-1.5 font-mono text-xs text-navy-600">
                    {b.bookingRef}
                    {b.source === 'walk_in' && <WalkInBadge />}
                  </div>
                </td>
                <td className="text-navy-700 md:px-2 md:py-2.5">
                  {roomTypeLabel(b.roomType, b.roomTypeName)}{b.roomNumber ? ` · ${b.roomNumber}` : ''}
                </td>
                <td className="text-navy-700 md:px-2 md:py-2.5">{b.stayLabel ?? stayLabel(b.durationHours)}</td>
                <td className="md:px-2 md:py-2.5">
                  {b.source === 'walk_in' || (b.paymentMethod && b.paymentMethod !== 'online') ? (
                    <span className="text-[13px] font-semibold text-success-600">
                      {b.paymentMethod && b.paymentMethod !== 'online' ? `${paymentMethodLabel(b.paymentMethod)} at desk` : 'Paid at desk'}
                    </span>
                  ) : isPaid(b) ? (
                    <span className="text-[13px] font-semibold text-success-600">Paid in app</span>
                  ) : (
                    <span className="rounded-full border-[1.5px] border-dashed border-warning-700 px-2 py-0.5 text-xs font-bold text-warning-800">Unpaid</span>
                  )}
                  {(b.amountDuePaise ?? 0) > 0 && (
                    deskCan(b, 'collect', role, now) ? (
                      <button
                        type="button"
                        onClick={() => desk.collect(b)}
                        aria-label={`Collect ${inr(b.amountDuePaise)} from ${b.guestName ?? b.bookingRef}`}
                        className="mt-1 block min-h-9 rounded-full border border-warning-300 bg-warning-50 px-2.5 text-xs font-bold text-warning-800 hover:bg-warning-100"
                      >
                        Collect {inr(b.amountDuePaise)}
                      </button>
                    ) : (
                      <span className="mt-1 block text-xs font-bold text-warning-800">Due {inr(b.amountDuePaise)}</span>
                    )
                  )}
                </td>
                <td className="col-span-2 md:px-2 md:py-2.5 md:text-right">
                  {a && a.kind === 'wait' ? (
                    <span className="text-xs text-navy-600">{a.label}</span>
                  ) : a ? (
                    <ActionButton
                      tone={a.tone}
                      onClick={() => desk.runNext(b)}
                      disabled={desk.checkingOutId === b.id}
                      aria-label={`${a.label}: ${b.guestName ?? b.bookingRef}`}
                    >
                      {a.label}
                    </ActionButton>
                  ) : (
                    <StatusPill booking={b} now={now} />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function HandoverBanner({ propertyId, latest }: { propertyId: string; latest: Handover | null }) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const ack = useMutation({
    mutationFn: (id: string) => deskApi.ackHandover(propertyId, id),
    onSuccess: () => {
      refreshPropertyViews(qc, propertyId)
      toast.success('Handover acknowledged')
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  })
  if (!latest || latest.acknowledgedAt || latest.fromUserId === user?.id) return null
  return (
    <section aria-label="Shift handover" className="flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-xl border border-warning-300 bg-warning-50 px-4 py-3">
      <p className="flex-[1_1_400px] text-sm text-navy-900">
        <b>Handover from {latest.fromName} · {formatISTTime(latest.createdAt)}:</b> {latest.text}
      </p>
      <button
        type="button"
        onClick={() => ack.mutate(latest.id)}
        disabled={ack.isPending}
        className="min-h-11 rounded-[10px] border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50 disabled:opacity-50"
      >
        Got it
      </button>
    </section>
  )
}

function KpiStrip({ today, now }: { today: DeskToday; now: number }) {
  const due = today.arrivals.filter((b) => b.status === 'confirmed' || b.status === 'pending_payment')
  const nextArr = [...due].filter((b) => isPaid(b)).sort((a, b) => a.checkInAt.localeCompare(b.checkInAt))[0]
  const departing = new Set([...today.departures, ...today.overdue].filter((b) => b.status === 'checked_in').map((b) => b.id))
  const overdueN = today.inHouse.filter((b) => isOverdue(b, now)).length
  const roomsFree = today.freeNow.filter((r) => r.type !== 'dorm')
  const dorm = today.freeNow.filter((r) => r.type === 'dorm')
  const sum = (rows: typeof today.freeNow, k: 'sellable' | 'inUse' | 'free') => rows.reduce((n, r) => n + (r[k] ?? 0), 0)
  const kpis = [
    { label: 'Arrivals to come', value: String(due.length), note: nextArr ? `Next: ${nextArr.guestName ?? nextArr.bookingRef} · ${formatISTTime(nextArr.checkInAt)}` : 'None left today' },
    { label: 'Departures to go', value: String(departing.size), note: overdueN ? `⚠ ${overdueN} overdue now` : 'None overdue', danger: overdueN > 0 },
    {
      label: 'Occupied now',
      value: `${sum(roomsFree, 'inUse')} / ${sum(roomsFree, 'sellable')}`,
      note: dorm.length ? `+ ${sum(dorm, 'inUse')} of ${sum(dorm, 'sellable')} dorm beds` : 'No dorm beds',
    },
    { label: 'Rooms free now', value: String(sum(roomsFree, 'free')), note: 'Includes cleaning time' },
  ]
  return (
    <section aria-label="Today at a glance" className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-white lg:grid-cols-4">
      {kpis.map((k) => (
        <dl key={k.label} className="m-0 flex flex-col gap-0.5 border-b border-r border-border px-4 py-3 last:border-r-0 lg:border-b-0">
          <dt className="text-xs font-semibold uppercase tracking-wider text-navy-500">{k.label}</dt>
          <dd className="m-0 font-display text-[22px] font-bold text-navy-900">{k.value}</dd>
          <dd className={cn('m-0 text-[13px]', k.danger ? 'font-bold text-error-700' : 'text-navy-700')}>{k.note}</dd>
        </dl>
      ))}
    </section>
  )
}

function FreeNowCard({ today }: { today: DeskToday }) {
  const desk = useDeskActions()
  return (
    <Panel aria-label="Free rooms now" className="flex min-w-[260px] flex-[1_1_280px] flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-base font-semibold text-navy-900">Free rooms now</h2>
        <span className="text-xs text-navy-600">Includes cleaning time</span>
      </div>
      <ul className="flex flex-col gap-2">
        {today.freeNow.map((r) => (
          <li key={r.roomTypeId} className="rounded-[12px] border border-border bg-navy-50 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-navy-900">{roomTypeLabel(r.type)}</span>
              <span
                className={cn(
                  'text-sm font-bold',
                  r.free === 0 ? 'text-error-700' : r.free === 1 ? 'text-warning-800' : 'text-success-600',
                )}
              >
                {r.free === 0 ? 'Sold out' : `${r.free} of ${r.sellable} free`}
              </span>
            </div>
            <div className="mt-1.5 flex gap-1" aria-hidden>
              {Array.from({ length: Math.max(r.sellable, 0) }, (_, i) => (
                <span key={i} className={cn('h-2 flex-1 rounded-[3px]', i < r.free ? 'bg-success-600' : 'bg-navy-200')} />
              ))}
            </div>
          </li>
        ))}
        {today.freeNow.length === 0 && <li className="text-sm text-navy-600">No room types on sale.</li>}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/owner/availability" className="text-sm font-bold text-primary-800">Open full availability →</Link>
        <button type="button" onClick={desk.openWalkIn} className="text-sm font-semibold text-navy-900 underline decoration-navy-400 underline-offset-[3px]">
          Book a walk-in
        </button>
      </div>
    </Panel>
  )
}

function OwnerBand({ propertyId, today }: { propertyId: string; today: DeskToday }) {
  const [open, setOpen] = useState(true)
  const dash = useQuery({ queryKey: ['owner-dashboard', propertyId], queryFn: () => ownerDashboardApi.get(propertyId), retry: false })
  const week = useQuery({ queryKey: ['owner-analytics', propertyId, 7], queryFn: () => ownerAnalyticsApi.get(propertyId, 7), retry: false })
  const payouts = useQuery({ queryKey: ['owner-payouts', 'latest'], queryFn: () => ownerPayoutsApi.list(1, 1), retry: false })

  // Revenue is hidden from managers (null); this band is only for people who can see it.
  if (dash.data && typeof dash.data.revenuePaise !== 'number') return null
  const byDay = week.data?.revenueByDay ?? []
  // Always seven days, oldest first, so one busy day shows as one bar, not a solid block.
  const todayIst = istDateString()
  const lastSeven = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(todayIst, i - 6)
    return { date, revenuePaise: byDay.find((d) => d.date.slice(0, 10) === date)?.revenuePaise ?? 0 }
  })
  const peak = Math.max(1, ...lastSeven.map((d) => d.revenuePaise))
  const payout = payouts.data?.items[0]

  const cell = 'flex flex-col gap-1 border-b border-r border-border px-4 py-3 text-left last:border-r-0 sm:border-b-0'
  return (
    <section aria-label="Your business this week" className="overflow-hidden rounded-xl border border-border bg-white">
      <div className="flex items-center justify-between border-b border-navy-100 px-4 py-1.5">
        <h2 className="font-display text-sm font-semibold text-navy-900">Your business this week</h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="min-h-9 px-1.5 text-sm font-semibold text-navy-700 underline">
          {open ? 'Hide' : 'Show'}
        </button>
      </div>
      {open && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <Link to="/owner/analytics" className={cn(cell, 'hover:bg-navy-50')}>
            <SectionLabel>Earned · last 7 days</SectionLabel>
            <span className="flex items-end gap-3">
              <span className="font-display text-xl font-bold text-navy-900">{week.data ? inr(week.data.totals.revenuePaise) : '—'}</span>
              {byDay.length > 0 && (
                <span role="img" aria-label="Earned per day, last 7 days" className="flex h-[30px] items-end gap-[3px]">
                  {lastSeven.map((d) => (
                    <span
                      key={d.date}
                      className={cn('w-[10px] rounded-[2px]', d.revenuePaise > 0 ? 'bg-primary-700' : 'bg-navy-200')}
                      style={{ height: d.revenuePaise > 0 ? `${Math.max(12, (d.revenuePaise / peak) * 100)}%` : '2px' }}
                    />
                  ))}
                </span>
              )}
            </span>
            <span className="text-[13px] text-navy-700">{week.data ? `${week.data.totals.bookings} bookings` : 'Loading…'}</span>
            <span className="text-[13px] font-bold text-primary-800">Analytics →</span>
          </Link>
          <div className={cell}>
            <SectionLabel>Bookings today</SectionLabel>
            <span className="font-display text-xl font-bold text-navy-900">{dash.data ? dash.data.today : '—'}</span>
            <span className="text-[13px] text-navy-700">{dash.data ? `${dash.data.upcoming} upcoming` : ''}</span>
          </div>
          <div className={cell}>
            <SectionLabel>Paid in app today</SectionLabel>
            <span className="font-display text-xl font-bold text-navy-900">
              {today.revenueTodayPaise != null ? inr(today.revenueTodayPaise) : '—'}
            </span>
            <span className="text-[13px] text-navy-700">Desk cash is in Day close</span>
          </div>
          <Link to="/owner/payouts" className={cn(cell, 'hover:bg-navy-50')}>
            <SectionLabel>Latest payout</SectionLabel>
            <span className="font-display text-xl font-bold text-navy-900">{payout ? inr(payout.netAmountPaise) : '—'}</span>
            <span className="text-[13px] text-navy-700">{payout ? sentenceCase(payout.status.replace(/_/g, ' ')) : 'No payouts yet'}</span>
            <span className="text-[13px] font-bold text-primary-800">Payouts →</span>
          </Link>
        </div>
      )}
    </section>
  )
}

/** "in transit" → "In transit": sentence case, as everywhere in the portal. */
function sentenceCase(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text
}
