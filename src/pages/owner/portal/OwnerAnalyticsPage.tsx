import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { ownerAnalyticsApi, normaliseLengthMix, type OwnerAnalytics } from '@/lib/api/ownerAnalytics'
import { paiseText } from '@/lib/pricing-rules'
import { addDays, istDate, shortDayLabel } from '@/lib/ist'
import { cn } from '@/lib/utils'
import { ErrorBlock, LoadingBlock, NoPropertyNotice, OwnerOnlyNotice, PageHeader, Panel, PanelTitle } from './owner-ui'

const RANGES = [7, 30] as const
type Range = (typeof RANGES)[number]

/** Sum of revenue for IST days in [from, to] (inclusive, YYYY-MM-DD). */
function sumDays(rows: OwnerAnalytics['revenueByDay'], from: string, to: string): number {
  return rows.filter((r) => r.date >= from && r.date <= to).reduce((s, r) => s + r.revenuePaise, 0)
}

/** Earned in the last 7 IST days vs the 7 before (needs a 14-day window). */
function weekOverWeek(rows: OwnerAnalytics['revenueByDay'], today = istDate()) {
  const thisWeek = sumDays(rows, addDays(today, -6), today)
  const lastWeek = sumDays(rows, addDays(today, -13), addDays(today, -7))
  const changePct = lastWeek > 0 ? ((thisWeek - lastWeek) / lastWeek) * 100 : null
  return { thisWeek, lastWeek, changePct }
}

/** One bar per IST day for the range, including days with nothing sold. */
function filledDays(rows: OwnerAnalytics['revenueByDay'], days: number, today = istDate()) {
  const byDate = new Map(rows.map((r) => [r.date, r.revenuePaise]))
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1)
    return { date, revenuePaise: byDate.get(date) ?? 0 }
  })
}

function Kpi({ label, value, sub, testId }: { label: string; value: string; sub?: React.ReactNode; testId?: string }) {
  return (
    <div className="border-b border-border px-4 py-3.5 sm:border-b-0 sm:border-r last:border-0" data-testid={testId}>
      <dt className="text-xs font-semibold uppercase tracking-[0.05em] text-navy-500">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-bold text-navy-900">{value}</dd>
      {sub && <dd className="mt-0.5 text-xs text-navy-600">{sub}</dd>}
    </div>
  )
}

function BarRow({ label, pct, right, title }: { label: string; pct: number; right: string; title?: string }) {
  return (
    <div className="flex items-center gap-2.5 text-sm" title={title}>
      <span className="w-24 shrink-0 text-navy-800">{label}</span>
      <div className="h-2.5 flex-1 rounded-full bg-navy-100" aria-hidden>
        <div className="h-2.5 rounded-full bg-[#C74800]" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
      <b className="w-14 text-right text-navy-900">{right}</b>
    </div>
  )
}

function AnalyticsBody({ data, week, range }: { data: OwnerAnalytics; week: ReturnType<typeof weekOverWeek> | null; range: Range }) {
  const mix = normaliseLengthMix(data.lengthMix)
  const mixTotal = mix.reduce((s, b) => s + b.count, 0)
  const days = filledDays(data.revenueByDay, range)
  const max = Math.max(...days.map((d) => d.revenuePaise), 1)
  const sold = data.totals.roomHoursSold ?? null
  const sellable = data.totals.roomHoursSellable ?? null
  const avgHours = data.totals.avgHoursPerStay ?? null
  const occupancy = sold != null && sellable ? Math.round((sold / sellable) * 100) : null
  const typeTotal = Object.values(data.byType).reduce((s, n) => s + n, 0)
  const tick = range === 7 ? 1 : 5

  return (
    <>
      <Panel className="overflow-hidden p-0">
        <dl className="grid sm:grid-cols-2 lg:grid-cols-4">
          <Kpi
            label="Room-hours sold"
            value={occupancy != null ? `${occupancy}%` : sold != null ? `${sold.toLocaleString('en-IN')} h` : '—'}
            sub={occupancy != null && sold != null ? `${sold.toLocaleString('en-IN')} of ${sellable?.toLocaleString('en-IN')} room-hours · rooms only` : 'Hours guests stayed, all rooms'}
            testId="kpi-room-hours"
          />
          <Kpi
            label="Earned · last 7 days"
            value={week ? paiseText(week.thisWeek) : '—'}
            sub={week ? (
              week.changePct == null ? `Previous 7 days ${paiseText(week.lastWeek)}` : (
                <span className={week.changePct >= 0 ? 'font-semibold text-success-700' : 'font-semibold text-error-700'}>
                  {week.changePct >= 0 ? '▲' : '▼'} {Math.abs(week.changePct).toFixed(1)}% vs previous 7 days ({paiseText(week.lastWeek)})
                </span>
              )
            ) : undefined}
            testId="kpi-week"
          />
          <Kpi label={`Bookings · ${range} days`} value={String(data.totals.bookings)} sub={`Average ${paiseText(data.totals.avgBookingValuePaise)} per booking`} />
          <Kpi
            label="Average stay"
            value={avgHours != null ? `${Number(avgHours).toFixed(1)} h` : '—'}
            sub="Hours per stay, before extensions"
            testId="kpi-avg-hours"
          />
        </dl>
      </Panel>

      <Panel aria-labelledby="revenue-by-day">
        <PanelTitle id="revenue-by-day">Guest payments by day (IST) · last {range} days</PanelTitle>
        <p className="mt-1 text-xs text-navy-600">Confirmed, checked-in and completed bookings, including GST. Total {paiseText(data.totals.revenuePaise)}.</p>
        <div className="mt-4 flex gap-2.5">
          <div aria-hidden className="flex h-[180px] w-12 flex-col justify-between text-right text-xs text-navy-600">
            <span>{paiseText(max)}</span><span>{paiseText(max / 2)}</span><span>₹0</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className={cn('flex h-[180px] items-end border-b border-navy-300', range === 7 ? 'gap-3' : 'gap-1')} role="img" aria-label={`Guest payments per day for the last ${range} days`}>
              {days.map((d) => (
                <div
                  key={d.date}
                  title={`${shortDayLabel(d.date)}: ${paiseText(d.revenuePaise)}`}
                  className="flex-1 rounded-t-[4px] bg-primary-600"
                  style={{ height: `${Math.round((d.revenuePaise / max) * 100)}%`, minHeight: d.revenuePaise > 0 ? 2 : 0 }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex justify-between text-xs text-navy-600" aria-hidden>
              {days.filter((_, i) => i % tick === 0).map((d) => <span key={d.date}>{shortDayLabel(d.date)}</span>)}
            </div>
          </div>
        </div>
        <table className="sr-only">
          <caption>Guest payments by IST day</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Amount</th></tr></thead>
          <tbody>{days.map((d) => <tr key={d.date}><td>{d.date}</td><td>{paiseText(d.revenuePaise)}</td></tr>)}</tbody>
        </table>
      </Panel>

      <div className="flex flex-wrap gap-3">
        <Panel className="flex min-w-[300px] flex-1 flex-col gap-2.5" aria-labelledby="length-mix">
          <PanelTitle id="length-mix">Length of stay</PanelTitle>
          {mixTotal === 0 ? (
            <p className="text-sm text-navy-500">No stays in this range yet.</p>
          ) : mix.map((b) => (
            <BarRow key={b.key} label={b.label} pct={(b.count / mixTotal) * 100} right={`${Math.round((b.count / mixTotal) * 100)}%`} title={`${b.count} stay${b.count === 1 ? '' : 's'}`} />
          ))}
        </Panel>
        <Panel className="flex min-w-[300px] flex-1 flex-col gap-2.5" aria-labelledby="stay-type">
          <PanelTitle id="stay-type">Hourly vs full day</PanelTitle>
          {typeTotal === 0 ? (
            <p className="text-sm text-navy-500">No bookings in this range yet.</p>
          ) : (
            <>
              <BarRow label="Under 24 h" pct={((data.byType.hourly ?? 0) / typeTotal) * 100} right={String(data.byType.hourly ?? 0)} />
              <BarRow label="24 h or more" pct={((data.byType.fullday ?? 0) / typeTotal) * 100} right={String(data.byType.fullday ?? 0)} />
            </>
          )}
        </Panel>
      </div>
    </>
  )
}

export function OwnerAnalyticsPage() {
  const { propertyId, isOwner } = useActiveProperty()
  const [range, setRange] = useState<Range>(7)

  const main = useQuery({
    queryKey: ['owner-analytics', propertyId, range],
    queryFn: () => ownerAnalyticsApi.get(propertyId as string, range),
    enabled: !!propertyId && isOwner,
  })
  // Two weeks of days for "last 7 days vs previous 7".
  const twoWeeks = useQuery({
    queryKey: ['owner-analytics', propertyId, 14],
    queryFn: () => ownerAnalyticsApi.get(propertyId as string, 14),
    enabled: !!propertyId && isOwner,
  })

  if (!propertyId) return <NoPropertyNotice />
  if (!isOwner) return <OwnerOnlyNotice what="analytics" />

  const week = twoWeeks.data ? weekOverWeek(twoWeeks.data.revenueByDay) : null

  return (
    <div className="space-y-4">
      <PageHeader title="Analytics" subtitle="How your rooms sell, by IST day." />
      <div role="group" aria-label="Range" className="inline-flex gap-0.5 self-start rounded-[10px] bg-navy-100 p-[3px]">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={range === r}
            onClick={() => setRange(r)}
            className={cn(
              'min-h-[36px] rounded-[8px] px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
              range === r ? 'bg-white text-navy-900 shadow-1' : 'text-navy-600 hover:text-navy-900',
            )}
          >
            Last {r} days
          </button>
        ))}
      </div>
      {main.isLoading ? <LoadingBlock label="Loading analytics" />
        : main.isError || !main.data ? <ErrorBlock>Could not load analytics. Refresh the page to try again.</ErrorBlock>
          : <AnalyticsBody data={main.data} week={week} range={range} />}
    </div>
  )
}
