import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  superAdminApi,
  type PlatformSettings,
  type UpdateSettingsPayload,
} from '@/lib/api/superAdminApi'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { SectionCard } from '@/components/shared/SectionCard'
import { FieldWrapper } from '@/components/shared/FieldWrapper'
import { Skeleton } from '@/components/ui/skeleton'
import { FestivalDatesPanel } from './FestivalDatesPanel'
import { parsePercents } from '@/lib/super-admin-rules'

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const num = () => z.number({ error: 'Required' })

const settingsSchema = z
  .object({
    commissionPct: num().min(0, 'Min 0%').max(30, 'Max 30%'),
    payoutDayOfWeek: num().int().min(0, 'Must be 0–6').max(6, 'Must be 0–6'),
    minBookingHours: num().int().min(1, 'Min 1 hour').max(4, 'Max 4 hours'),
    cancellationWindowHours: num().int().min(0, 'Min 0 hours').max(72, 'Max 72 hours'),
    // M11 — per-hour pricing with a full-day cap
    maxStayDays: num().int('Whole days only').min(1, 'Min 1 day').max(30, 'Max 30 days'),
    hourlyRateMinRupees: num().int('Whole rupees only').min(1, 'Min ₹1'),
    hourlyRateMaxRupees: num().int('Whole rupees only').min(1, 'Min ₹1'),
    dayToHourlyMinRatio: num().min(1, 'Min 1×').max(24, 'Max 24×'),
    shortStayHoldMinutes: num().int('Whole minutes only').min(5, 'Min 5 minutes').max(60, 'Max 60 minutes'),
    gstThresholdRupees: num().int('Whole rupees only').min(0, 'Min ₹0'),
    gstLowPct: num().min(0, 'Min 0%').max(28, 'Max 28%'),
    gstHighPct: num().min(0, 'Min 0%').max(28, 'Max 28%'),
    gstHourlyBasis: z.enum(['room_day_price', 'charged_amount']),
    tcsPct: num().min(0, 'Min 0%').max(5, 'Max 5%'),
    commissionGstPct: num().min(0, 'Min 0%').max(28, 'Max 28%'),
    walkInCommissionPct: num().min(0, 'Min 0%').max(30, 'Max 30%'),
    festivalMaxRaisePct: num().int('Whole percent only').min(1, 'Min 1%').max(100, 'Max 100%'),
    festivalPresetPercentsText: z.string(),
  })
  .superRefine((v, ctx) => {
    const parsed = parsePercents(v.festivalPresetPercentsText)
    if (typeof parsed === 'string') ctx.addIssue({ code: 'custom', path: ['festivalPresetPercentsText'], message: parsed })
    else if (parsed.some((p) => p > v.festivalMaxRaisePct)) {
      ctx.addIssue({ code: 'custom', path: ['festivalPresetPercentsText'], message: `Each increase must be at most the ${v.festivalMaxRaisePct}% limit` })
    }
  })
  .refine((v) => v.hourlyRateMaxRupees > v.hourlyRateMinRupees, {
    path: ['hourlyRateMaxRupees'],
    message: 'Must be more than the minimum hourly rate',
  })
  .refine((v) => v.gstHighPct >= v.gstLowPct, {
    path: ['gstHighPct'],
    message: 'Must be at least the lower GST rate',
  })
type SettingsForm = z.infer<typeof settingsSchema>


/** Platform defaults (plan §4) fill fields an older server doesn't send yet. */
function toForm(s: PlatformSettings): SettingsForm {
  const n = (v: number | string | undefined, d: number) => (v == null || v === '' ? d : Number(v))
  return {
    commissionPct: Number(s.commissionPct),
    payoutDayOfWeek: s.payoutDayOfWeek,
    minBookingHours: s.minBookingHours,
    cancellationWindowHours: s.cancellationWindowHours,
    maxStayDays: n(s.maxStayDays, 7),
    hourlyRateMinRupees: Math.round(n(s.hourlyRateMinPaise, 10_000) / 100),
    hourlyRateMaxRupees: Math.round(n(s.hourlyRateMaxPaise, 500_000) / 100),
    dayToHourlyMinRatio: n(s.dayToHourlyMinRatio, 4),
    shortStayHoldMinutes: n(s.shortStayHoldMinutes, 10),
    gstThresholdRupees: Math.round(n(s.gstThresholdPaise, 750_000) / 100),
    gstLowPct: n(s.gstLowPct, 5),
    gstHighPct: n(s.gstHighPct, 18),
    gstHourlyBasis: s.gstHourlyBasis ?? 'charged_amount',
    tcsPct: n(s.tcsPct, 0.5),
    commissionGstPct: n(s.commissionGstPct, 18),
    walkInCommissionPct: n(s.walkInCommissionPct, 0),
    festivalMaxRaisePct: n(s.festivalMaxRaisePct, 50),
    festivalPresetPercentsText: (s.festivalPresetPercents ?? [10, 20, 30]).join(', '),
  }
}

/** `serverHasGstRules`: an older server has no TCS or commission-GST settings and would refuse them. */
function toPayload(v: SettingsForm, serverHasGstRules = true): UpdateSettingsPayload {
  const { tcsPct, commissionGstPct, ...rest } = toPayloadAll(v)
  return serverHasGstRules ? { ...rest, tcsPct, commissionGstPct } : rest
}

function toPayloadAll(v: SettingsForm): UpdateSettingsPayload {
  return {
    commissionPct: v.commissionPct,
    payoutDayOfWeek: v.payoutDayOfWeek,
    minBookingHours: v.minBookingHours,
    cancellationWindowHours: v.cancellationWindowHours,
    maxStayDays: v.maxStayDays,
    hourlyRateMinPaise: v.hourlyRateMinRupees * 100,
    hourlyRateMaxPaise: v.hourlyRateMaxRupees * 100,
    dayToHourlyMinRatio: v.dayToHourlyMinRatio,
    shortStayHoldMinutes: v.shortStayHoldMinutes,
    gstThresholdPaise: v.gstThresholdRupees * 100,
    gstLowPct: v.gstLowPct,
    gstHighPct: v.gstHighPct,
    gstHourlyBasis: v.gstHourlyBasis,
    tcsPct: v.tcsPct,
    commissionGstPct: v.commissionGstPct,
    walkInCommissionPct: v.walkInCommissionPct,
    festivalMaxRaisePct: v.festivalMaxRaisePct,
    festivalPresetPercents: parsePercents(v.festivalPresetPercentsText) as number[],
  }
}

const GST_BASIS_HELP: Record<SettingsForm['gstHourlyBasis'], string> = {
  room_day_price:
    "The threshold is tested against the room's full-day price, even for a 3-hour stay. Government rules test the value actually charged, so use this only if your CA advises it.",
  charged_amount:
    'Government rules: the threshold is tested against the value actually charged per room per day, so a short stay on an expensive room usually falls in the lower slab.',
}

export function SuperAdminSettingsPage() {
  const qc = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-settings'],
    queryFn: superAdminApi.getSettings,
    staleTime: 60_000,
  })

  const { register, handleSubmit, reset, watch, formState: { errors, isDirty } } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
  })

  useEffect(() => {
    if (data) reset(toForm(data))
  }, [data, reset])

  const save = useMutation({
    mutationFn: (payload: UpdateSettingsPayload) => superAdminApi.updateSettings(payload),
    onSuccess: (updated) => {
      toast.success('Settings saved')
      qc.setQueryData(['super-admin-settings'], updated)
      reset(toForm(updated))
    },
    onError: (err: Error) => toast.error(err.message || 'Failed to save settings'),
  })

  const onSubmit = (values: SettingsForm) => save.mutate(toPayload(values, data?.tcsPct != null))
  const basis: SettingsForm['gstHourlyBasis'] = watch('gstHourlyBasis') ?? 'charged_amount'

  return (
    <div className="space-y-6" data-testid="super-admin-settings-page">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900">Platform Settings</h1>
        <p className="mt-1 text-sm text-navy-500">Configure global platform parameters</p>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
          <SectionCard title="Revenue & Payouts" subtitle="Commission and payout schedule">
            <div className="grid gap-5 sm:grid-cols-3">
              <FieldWrapper label="Commission %" hint="Platform cut taken from each app booking (0–30)" error={errors.commissionPct?.message} required>
                <Input {...register('commissionPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={30} aria-label="Commission %" data-testid="commission-pct-input" />
              </FieldWrapper>
              <FieldWrapper label="Walk-in commission %" hint="Desk bookings. 0 at launch: walk-ins are only recorded." error={errors.walkInCommissionPct?.message} required>
                <Input {...register('walkInCommissionPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={30} aria-label="Walk-in commission %" data-testid="walkin-commission-input" />
              </FieldWrapper>
              <FieldWrapper
                label="Payout day of week"
                hint={`0 = Sunday … 6 = Saturday (currently: ${data ? DOW_LABELS[data.payoutDayOfWeek] : '—'})`}
                error={errors.payoutDayOfWeek?.message}
                required
              >
                <Input {...register('payoutDayOfWeek', { valueAsNumber: true })} type="number" step={1} min={0} max={6} aria-label="Payout day of week" data-testid="payout-day-input" />
              </FieldWrapper>
            </div>
          </SectionCard>

          <SectionCard title="Stays" subtitle="Platform limits. Each hotel picks its own minimum stay of 1, 2 or 3 hours.">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <FieldWrapper label="Platform minimum stay (hours)" hint="Floor for every hotel (1–4)" error={errors.minBookingHours?.message} required>
                <Input {...register('minBookingHours', { valueAsNumber: true })} type="number" step={1} min={1} max={4} aria-label="Platform minimum stay (hours)" data-testid="min-hours-input" />
              </FieldWrapper>
              <FieldWrapper label="Longest stay (days)" hint="Default 7 days" error={errors.maxStayDays?.message} required>
                <Input {...register('maxStayDays', { valueAsNumber: true })} type="number" step={1} min={1} max={30} aria-label="Longest stay (days)" data-testid="max-stay-days-input" />
              </FieldWrapper>
              <FieldWrapper label="Unpaid hold, short stays (minutes)" hint="Room held for unpaid app bookings under 24 h" error={errors.shortStayHoldMinutes?.message} required>
                <Input {...register('shortStayHoldMinutes', { valueAsNumber: true })} type="number" step={1} min={5} max={60} aria-label="Unpaid hold, short stays (minutes)" data-testid="hold-minutes-input" />
              </FieldWrapper>
              <FieldWrapper label="Cancellation window (hrs)" hint="0–72 hours before check-in" error={errors.cancellationWindowHours?.message} required>
                <Input {...register('cancellationWindowHours', { valueAsNumber: true })} type="number" step={1} min={0} max={72} aria-label="Cancellation window (hrs)" data-testid="cancellation-window-input" />
              </FieldWrapper>
            </div>
          </SectionCard>

          <SectionCard title="Owner price rules" subtitle="Checked whenever an owner saves room prices">
            <div className="grid gap-5 sm:grid-cols-3">
              <FieldWrapper label="Hourly rate minimum (₹)" error={errors.hourlyRateMinRupees?.message} required>
                <Input {...register('hourlyRateMinRupees', { valueAsNumber: true })} type="number" step={1} min={1} prefix="₹" aria-label="Hourly rate minimum (₹)" data-testid="hourly-min-input" />
              </FieldWrapper>
              <FieldWrapper label="Hourly rate maximum (₹)" error={errors.hourlyRateMaxRupees?.message} required>
                <Input {...register('hourlyRateMaxRupees', { valueAsNumber: true })} type="number" step={1} min={1} prefix="₹" aria-label="Hourly rate maximum (₹)" data-testid="hourly-max-input" />
              </FieldWrapper>
              <FieldWrapper label="Full day vs hourly (minimum ×)" hint="Full-day price must be at least this many times the hourly rate" error={errors.dayToHourlyMinRatio?.message} required>
                <Input {...register('dayToHourlyMinRatio', { valueAsNumber: true })} type="number" step="0.5" min={1} max={24} aria-label="Full day vs hourly (minimum ×)" data-testid="day-ratio-input" />
              </FieldWrapper>
            </div>
          </SectionCard>

          <SectionCard title="Festival prices" subtitle="What hotel owners can choose for festival dates. A booking keeps the price it was made at.">
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldWrapper label="Most above normal (%)" hint="No festival price can go higher than this (1–100)" error={errors.festivalMaxRaisePct?.message} required>
                <Input {...register('festivalMaxRaisePct', { valueAsNumber: true })} type="number" step={1} min={1} max={100} aria-label="Festival price limit (%)" data-testid="festival-max-input" />
              </FieldWrapper>
              <FieldWrapper label="Ready-made increases (%)" hint="Owners pick one in a tap, for example 10, 20, 30" error={errors.festivalPresetPercentsText?.message} required>
                <Input {...register('festivalPresetPercentsText')} inputMode="numeric" aria-label="Ready-made festival increases (%)" data-testid="festival-presets-input" />
              </FieldWrapper>
            </div>
          </SectionCard>

          <SectionCard title="GST on room charges" subtitle="Set to government rules (5% up to ₹7,500 per room per day, 18% above). Saved on every booking, so a change applies to new bookings only.">
            <div className="grid gap-5 sm:grid-cols-3">
              <FieldWrapper label="Threshold per day (₹)" hint="At or below: lower rate" error={errors.gstThresholdRupees?.message} required>
                <Input {...register('gstThresholdRupees', { valueAsNumber: true })} type="number" step={1} min={0} prefix="₹" aria-label="GST threshold per day (₹)" data-testid="gst-threshold-input" />
              </FieldWrapper>
              <FieldWrapper label="GST at or below (%)" hint="No input tax credit" error={errors.gstLowPct?.message} required>
                <Input {...register('gstLowPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={28} aria-label="GST at or below threshold (%)" data-testid="gst-low-input" />
              </FieldWrapper>
              <FieldWrapper label="GST above (%)" error={errors.gstHighPct?.message} required>
                <Input {...register('gstHighPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={28} aria-label="GST above threshold (%)" data-testid="gst-high-input" />
              </FieldWrapper>
              <div className="sm:col-span-3">
                <FieldWrapper label="Threshold test for stays under 24 hours" required>
                  <Select {...register('gstHourlyBasis')} aria-label="Threshold test for stays under 24 hours" data-testid="gst-basis-select" className="sm:max-w-md">
                    <option value="charged_amount">Amount charged (government rule)</option>
                    <option value="room_day_price">Room's full-day price</option>
                  </Select>
                </FieldWrapper>
                <p className="mt-2 text-xs text-navy-500" data-testid="gst-basis-help">{GST_BASIS_HELP[basis]}</p>
              </div>
            </div>
          </SectionCard>

          {data?.tcsPct != null && <SectionCard
            title="Who pays GST, TCS and GST on commission"
            subtitle="A GST-registered hotel pays the GST on its app bookings, and EzyHotels collects TCS from it. For a hotel that isn't registered, EzyHotels pays the GST (section 9(5)). Set each hotel's registration in the hotel directory."
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <FieldWrapper label="TCS (%)" hint="Section 52, on the price before GST. Government rate: 0.5%" error={errors.tcsPct?.message} required>
                <Input {...register('tcsPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={5} aria-label="TCS (%)" data-testid="tcs-input" />
              </FieldWrapper>
              <FieldWrapper label="GST on commission (%)" hint="Charged to the hotel on EzyHotels' commission. Government rate: 18%" error={errors.commissionGstPct?.message} required>
                <Input {...register('commissionGstPct', { valueAsNumber: true })} type="number" step="0.01" min={0} max={28} aria-label="GST on commission (%)" data-testid="commission-gst-input" />
              </FieldWrapper>
            </div>
          </SectionCard>}

          {data && (
            <p className="text-xs text-navy-400">
              Last updated:{' '}
              {new Date(data.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || save.isPending} data-testid="save-settings-btn">
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      )}
      <FestivalDatesPanel />
    </div>
  )
}
