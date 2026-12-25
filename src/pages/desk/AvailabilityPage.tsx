import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useNow } from '@/hooks/useNow'
import { DeskDialog, Field, Panel, SectionLabel, deskInputClass, nativeSelectClass } from '@/components/desk/DeskUi'
import { deskApi, deskKeys, type TimelineRoomType } from '@/lib/api/desk'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { apiErrorMessage } from '@/lib/api-error'
import { hoursOptionLabel, inr, roomTypeLabel } from '@/lib/desk/labels'
import { BAR_CLASS, BAR_LABEL, barLook, defaultAvailabilityDate, placeBars, type BarLook } from '@/lib/desk/timeline'
import { addDays, formatISTDay, formatISTTime, formatISTTimeSmart, istDateString, istToISO } from '@/lib/ist'
import { cn } from '@/lib/utils'

const HOUR = 3_600_000
const LEGEND: BarLook[] = ['due_now', 'arriving_later', 'in_house', 'overdue', 'unpaid', 'no_show', 'checked_out']

export function AvailabilityPage() {
  const { propertyId } = useActiveProperty()
  const [date, setDate] = useState(() => defaultAvailabilityDate())
  if (!propertyId) return <p className="text-sm text-navy-600">No property is linked to your account yet.</p>
  return (
    <div className="flex flex-col gap-3.5">
      <FreeRoomsFinder propertyId={propertyId} />
      <DayTimeline propertyId={propertyId} date={date} setDate={setDate} />
    </div>
  )
}

// ── Free rooms finder ───────────────────────────────────────────────────────

type Window = { from: number | 'now'; hours: number }

function FreeRoomsFinder({ propertyId }: { propertyId: string }) {
  const now = useNow(60_000)
  const today = istDateString(now)
  const [win, setWin] = useState<Window>({ from: 'now', hours: 3 })
  const fromMs = win.from === 'now' ? now : win.from

  const fromOpts = useMemo(() => {
    const out: { v: string; t: string }[] = [{ v: 'now', t: `Now (${formatISTTime(now)})` }]
    const firstHour = Math.ceil(now / HOUR) * HOUR
    const end = new Date(istToISO(addDays(today, 1), '06:00')).getTime()
    for (let t = firstHour; t <= end; t += HOUR) out.push({ v: String(t), t: `${formatISTTime(t)}${istDateString(t) !== today ? ' tomorrow' : ''}` })
    return out
  }, [now, today])
  const hourOpts = [1, 2, 3, 4, 5, 6, 8, 10, 12, 24, 48, 72, 168]

  const quickAll: { label: string; w: Window }[] = [
    { label: 'Next 3 hours', w: { from: 'now', hours: 3 } },
    { label: 'Next 6 hours', w: { from: 'now', hours: 6 } },
    { label: 'Tonight 8 PM – 12 AM', w: { from: new Date(istToISO(today, '20:00')).getTime(), hours: 4 } },
    { label: 'Overnight 11 PM – 6 AM', w: { from: new Date(istToISO(today, '23:00')).getTime(), hours: 7 } },
  ]
  const quick = quickAll.filter((q) => q.w.from === 'now' || q.w.from > now - HOUR)

  const fromIso = win.from === 'now' ? undefined : new Date(win.from).toISOString()
  const { data, isLoading, isError, error } = useQuery({
    queryKey: deskKeys.freeRooms(propertyId, win.hours, fromIso),
    queryFn: () => deskApi.freeRooms(propertyId, win.hours, fromIso),
    refetchInterval: 60_000,
  })
  const label = `${formatISTTime(fromMs)} – ${formatISTTime(fromMs + win.hours * HOUR)}${istDateString(fromMs + win.hours * HOUR) !== istDateString(fromMs) ? ` (${formatISTDay(fromMs + win.hours * HOUR)})` : ''}`

  return (
    <Panel aria-label="Free rooms" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-navy-900">Free rooms for {label}</h2>
        <span className="text-xs text-navy-600">Includes cleaning time</span>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {quick.map((q) => {
          const on = q.w.from === win.from && q.w.hours === win.hours
          return (
            <button
              key={q.label}
              type="button"
              aria-pressed={on}
              onClick={() => setWin(q.w)}
              className={cn('min-h-11 rounded-full border px-3.5 text-[13px] font-semibold', on ? 'border-navy-900 bg-navy-900 text-white' : 'border-navy-200 bg-white text-navy-700')}
            >
              {q.label}
            </button>
          )
        })}
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          From
          <select
            className={cn(nativeSelectClass, 'w-[190px]')}
            value={win.from === 'now' ? 'now' : String(win.from)}
            onChange={(e) => setWin((w) => ({ ...w, from: e.target.value === 'now' ? 'now' : Number(e.target.value) }))}
          >
            {win.from !== 'now' && !fromOpts.some((o) => o.v === String(win.from)) && (
              <option value={String(win.from)}>{formatISTTime(win.from)}</option>
            )}
            {fromOpts.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
          For
          <select className={cn(nativeSelectClass, 'w-[150px]')} value={win.hours} onChange={(e) => setWin((w) => ({ ...w, hours: Number(e.target.value) }))}>
            {!hourOpts.includes(win.hours) && <option value={win.hours}>{hoursOptionLabel(win.hours)}</option>}
            {hourOpts.map((h) => <option key={h} value={h}>{hoursOptionLabel(h)}</option>)}
          </select>
        </label>
      </div>
      {isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error)}</p>}
      {isLoading && <div className="h-16 animate-pulse rounded-lg bg-navy-50" />}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(data ?? []).map((r) => {
          const free = r.available ? r.free : 0
          return (
            <div key={r.roomTypeId} className="flex flex-col gap-1 rounded-[12px] border border-border bg-navy-50 px-3.5 py-3">
              <span className="text-sm font-semibold text-navy-900">{roomTypeLabel(r.type)}</span>
              <span className={cn('text-sm font-bold', free === 0 ? 'text-error-700' : free === 1 ? 'text-warning-800' : 'text-success-600')}>
                {free === 0 ? 'Sold out' : `${free} of ${r.sellable} free`}
              </span>
              <span className="text-xs text-navy-700">
                Free for the whole of {hoursOptionLabel(win.hours)}{r.quote ? ` · ${inr(r.quote.totalPaise)} incl. GST` : ''}
              </span>
            </div>
          )
        })}
      </div>
      <Link to="/owner/today" className="text-sm font-bold text-primary-800 sm:hidden">Back to Today →</Link>
    </Panel>
  )
}

// ── Day timeline ────────────────────────────────────────────────────────────

function DayTimeline({ propertyId, date, setDate }: { propertyId: string; date: string; setDate: (d: string) => void }) {
  const now = useNow()
  const [ooo, setOoo] = useState<TimelineRoomType | null>(null)
  const { data, isLoading, isError, error } = useQuery({
    queryKey: deskKeys.timeline(propertyId, date),
    queryFn: () => deskApi.timeline(propertyId, date),
    refetchInterval: 60_000,
  })
  const from = data?.window.from ?? istToISO(date, '06:00')
  const to = data?.window.to ?? istToISO(addDays(date, 1), '06:00')
  const w0 = new Date(from).getTime()
  const w1 = new Date(to).getTime()
  const nowPct = now >= w0 && now <= w1 ? ((now - w0) / (w1 - w0)) * 100 : null
  const tick = ['6 AM', '8 AM', '10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM', '10 PM', '12 AM', '2 AM', '4 AM']

  return (
    <Panel aria-label="Day timeline" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-navy-900">Day timeline</h2>
          <p className="text-xs text-navy-600">6 AM → 6 AM · numbers = rooms free that hour · hatched = cleaning time</p>
        </div>
        <div className="flex items-end gap-2">
          <button type="button" className="min-h-11 rounded-[10px] border border-navy-200 bg-white px-3 text-sm font-semibold" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
          <label className="flex flex-col gap-1 text-[13px] font-semibold text-navy-700">
            Date
            <Input type="date" className={cn(deskInputClass, 'w-[170px]')} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          <button type="button" className="min-h-11 rounded-[10px] border border-navy-200 bg-white px-3 text-sm font-semibold" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
          <button type="button" className="min-h-11 rounded-[10px] px-2 text-sm font-semibold text-primary-800 underline" onClick={() => setDate(defaultAvailabilityDate())}>Today</button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Legend">
        {LEGEND.map((k) => (
          <li key={k} className="flex items-center gap-1.5 text-xs text-navy-700">
            <span className={cn('inline-block h-3 w-[22px] rounded-full', BAR_CLASS[k])} aria-hidden />
            {BAR_LABEL[k]}
          </li>
        ))}
      </ul>

      {isError && <p role="alert" className="text-sm font-medium text-error-800">{apiErrorMessage(error, 'Could not load the timeline.')}</p>}
      {isLoading && <div className="h-48 animate-pulse rounded-lg bg-navy-50" />}

      {data && (
        <div className="overflow-x-auto">
          <div className="min-w-[980px]">
            <div className="ml-[170px] flex text-[11px] text-navy-600" aria-hidden>
              {tick.map((t) => <span key={t} className="flex-1">{t}</span>)}
            </div>
            {data.roomTypes.map((rt) => (
              <TimelineRow key={rt.roomTypeId} rt={rt} from={from} to={to} now={now} nowPct={nowPct} onOutOfOrder={() => setOoo(rt)} />
            ))}
            {data.roomTypes.length === 0 && <p className="py-6 text-sm text-navy-600">No room types yet.</p>}
          </div>
        </div>
      )}
      <p className="text-xs text-navy-600">Rooms are counted per type. The thin grey line under an hour means it has passed.</p>

      {ooo && <OutOfOrderModal propertyId={propertyId} rt={ooo} onClose={() => setOoo(null)} />}
    </Panel>
  )
}

function TimelineRow({ rt, from, to, now, nowPct, onOutOfOrder }: {
  rt: TimelineRoomType; from: string; to: string; now: number; nowPct: number | null; onOutOfOrder: () => void
}) {
  const { bars, lanes } = placeBars(rt.bookings, from, to)
  const sellable = rt.paused ? 0 : Math.max(0, rt.count - rt.outOfOrder)
  const name = roomTypeLabel(rt.type)
  return (
    <div className="flex gap-3 border-t border-border py-3">
      <div className="flex w-[158px] shrink-0 flex-col gap-0.5">
        <span className="text-sm font-semibold text-navy-900">{name}</span>
        <span className="text-xs text-navy-600">
          {rt.count} rooms{rt.outOfOrder ? ` · ${rt.outOfOrder} out of order` : ''}{rt.paused ? ' · not selling' : ''}
        </span>
        {rt.outOfOrder > 0 && rt.outOfOrderReason && (
          <span className="text-xs text-warning-800" data-testid={`ooo-reason-${rt.type}`}>Out of order: {rt.outOfOrderReason}</span>
        )}
        <button type="button" onClick={onOutOfOrder} aria-label={`Out of order: ${name}`} className="mt-0.5 self-start text-xs font-semibold text-primary-800 underline">
          Out of order…
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex gap-0.5" role="group" aria-label={`${name}: rooms free per hour`}>
          {rt.hours.map((h) => {
            const passed = new Date(h.at).getTime() + 3_600_000 <= now
            const label = `${formatISTTime(h.at)}: ${h.free} of ${sellable} free${passed ? ' (passed)' : ''}`
            return (
              <span
                key={h.at}
                role="img"
                aria-label={label}
                title={label}
                className={cn(
                  'flex h-[22px] flex-1 items-center justify-center rounded-[4px] text-[11px] font-bold',
                  h.free === 0 ? 'bg-error-100 text-error-800' : h.free === 1 ? 'bg-warning-100 text-warning-800' : 'bg-success-100 text-success-600',
                  passed && 'shadow-[inset_0_-3px_0_var(--color-navy-400)]',
                )}
              >
                {h.free}
              </span>
            )
          })}
        </div>
        <div className="desk-hour-grid relative rounded-[8px]" style={{ height: `${lanes * 38 - 6}px` }}>
          {nowPct != null && <span aria-hidden className="absolute -bottom-2 -top-2 w-0.5 bg-primary-600" style={{ left: `${nowPct}%` }} />}
          {bars.map(({ booking: b, lane, leftPct, widthPct, bufferPct }) => {
            const look = barLook(b, now)
            return (
              <div key={b.id} className="absolute flex h-8" style={{ top: lane * 38, left: `${leftPct}%`, width: `calc(${widthPct + bufferPct}% - 3px)` }}>
                <Link
                  to="/owner/bookings/$bookingId"
                  params={{ bookingId: b.id }}
                  aria-label={`${b.guestName ?? 'Guest'}, ${name}${b.roomNumber ? ` room ${b.roomNumber}` : ''}, ${formatISTTime(b.start)} to ${formatISTTimeSmart(b.end, b.start)}, ${BAR_LABEL[look].toLowerCase()}`}
                  className={cn('flex h-8 min-w-0 items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full px-2.5 text-xs font-semibold', BAR_CLASS[look])}
                  style={{ width: `${(widthPct / (widthPct + bufferPct || 1)) * 100}%` }}
                >
                  {b.guestName ?? b.ref}{b.roomNumber ? ` · ${b.roomNumber}` : ''} · {formatISTTime(b.start)}–{formatISTTime(b.end)}
                </Link>
                {bufferPct > 0 && <span aria-hidden title="Cleaning time" className="desk-buffer h-8 flex-1 rounded-r-full" />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function OutOfOrderModal({ propertyId, rt, onClose }: { propertyId: string; rt: TimelineRoomType; onClose: () => void }) {
  const qc = useQueryClient()
  const name = roomTypeLabel(rt.type)
  const [n, setN] = useState(String(rt.outOfOrder))
  const [why, setWhy] = useState(rt.outOfOrderReason ?? '')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setError(null), [n, why])

  const m = useMutation({
    mutationFn: (count: number) => deskApi.setOutOfOrder(propertyId, rt.roomTypeId, count, count > 0 ? why.trim() : undefined),
    onSuccess: (_r, count) => {
      refreshPropertyViews(qc, propertyId)
      toast.success(count ? `${count} ${name}${count > 1 ? 's' : ''} taken out of sale` : `${name} back in sale`)
      onClose()
    },
    onError: (err) => setError(apiErrorMessage(err)),
  })

  return (
    <DeskDialog
      open
      onOpenChange={(o) => { if (!o) onClose() }}
      title={`Out of order · ${name}`}
      description="Rooms out of order are removed from sale in the app and from the free-room counts."
      error={error}
      confirmLabel="Save"
      busy={m.isPending}
      onConfirm={() => {
        const count = Number(n)
        if (!Number.isInteger(count) || count < 0 || count > rt.count) return setError(`Enter 0 to ${rt.count}.`)
        if (count > 0 && why.trim().length < 3) return setError('Add a reason, e.g. "AC repair".')
        m.mutate(count)
      }}
    >
      <Field label={`How many rooms are out of order (0 to ${rt.count})`}>
        <Input className={deskInputClass} type="number" inputMode="numeric" min={0} max={rt.count} value={n} onChange={(e) => setN(e.target.value)} />
      </Field>
      <Field label="Reason">
        <Textarea rows={2} className="text-sm" value={why} onChange={(e) => setWhy(e.target.value)} />
      </Field>
      <SectionLabel className="normal-case tracking-normal">Guests already booked keep their rooms; the server refuses a number that would overbook.</SectionLabel>
    </DeskDialog>
  )
}
