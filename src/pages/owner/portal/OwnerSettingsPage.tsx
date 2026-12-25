import { forwardRef, useEffect, useId } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { ownerSettingsApi, type OwnerSettings } from '@/lib/api/ownerSettings'
import { apiErrorMessage } from '@/lib/api-error'
import { refreshPropertyViews } from '@/lib/desk/invalidate'
import { CLEANING_BUFFER_OPTIONS, MIN_STAY_OPTIONS, bufferTradeoffNote } from '@/lib/pricing-rules'
import { receptionContactSchema, type ReceptionContact } from '@/lib/reception-contact'
import { MIN_AGES, settingsSchema, settingsToForm, settingsToPayload, type SettingsForm } from '@/lib/owner-settings-form'
import { FestivalPricesPanel } from './FestivalPricesPanel'
import { ErrorBlock, LoadingBlock, NoPropertyNotice, OwnerOnlyNotice, PageHeader, Panel, PanelTitle } from './owner-ui'

type CheckRowProps = { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>

const CheckRow = forwardRef<HTMLInputElement, CheckRowProps>(({ id, label, hint, ...input }, ref) => (
  <div className="flex items-start gap-3">
    <input ref={ref} id={id} type="checkbox" className="mt-0.5 h-[22px] w-[22px] shrink-0 accent-[#C74800]" aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
    <div className="min-w-0">
      <label htmlFor={id} className="text-[15px] text-navy-900">{label}</label>
      {hint && <p id={`${id}-hint`} className="mt-0.5 text-xs text-navy-600">{hint}</p>}
    </div>
  </div>
))
CheckRow.displayName = 'CheckRow'

function SettingsFormView({ propertyId, settings }: { propertyId: string; settings: OwnerSettings }) {
  const qc = useQueryClient()
  const uid = useId()
  const id = (n: string) => `${uid}-${n}`
  const { register, handleSubmit, reset, watch, formState: { errors, isDirty } } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settingsToForm(settings),
  })

  useEffect(() => { reset(settingsToForm(settings)) }, [settings, reset])

  const save = useMutation({
    mutationFn: (values: SettingsForm) => ownerSettingsApi.update(propertyId, settingsToPayload(values)),
    onSuccess: (updated) => {
      toast.success('Settings saved')
      qc.setQueryData(['owner-settings', propertyId], updated)
      reset(settingsToForm(updated))
      // The desk reads requireGuestId and the minimum stay from desk/today.
      refreshPropertyViews(qc, propertyId)
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not save settings. Please try again.')),
  })

  const minStay = watch('minBookingHours')
  const buffer = watch('cleaningBufferMinutes')
  const nightDesk = watch('nightDesk')
  const active = watch('isActive')
  const tradeoff = bufferTradeoffNote(Number(minStay), Number(buffer))
  const asNumber = { setValueAs: (v: string) => Number(v) }

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="flex max-w-[820px] flex-col gap-3" aria-label="Property settings">
      <Panel className="space-y-4">
        <PanelTitle>Stays and check-in</PanelTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={id('min')} className="block text-sm font-semibold text-navy-700">Minimum stay</label>
            <Select id={id('min')} className="mt-1.5" {...register('minBookingHours', asNumber)} aria-describedby={tradeoff ? id('min-note') : undefined}>
              {MIN_STAY_OPTIONS.map((h) => <option key={h} value={h}>{h} hour{h === 1 ? '' : 's'}</option>)}
            </Select>
          </div>
          <div>
            <label htmlFor={id('buffer')} className="block text-sm font-semibold text-navy-700">Cleaning time between stays</label>
            <Select id={id('buffer')} className="mt-1.5" {...register('cleaningBufferMinutes', asNumber)}>
              {CLEANING_BUFFER_OPTIONS.map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </Select>
          </div>
        </div>
        {tradeoff && (
          <p id={id('min-note')} className="rounded-[10px] bg-warning-50 px-3 py-2 text-sm text-[#92400E]" data-testid="buffer-tradeoff-note">{tradeoff}</p>
        )}

        <CheckRow
          id={id('night')}
          label="Night desk: accept app check-ins 24 hours a day"
          hint="Only turn this on if someone is at the desk all night. A guest arriving to an empty desk at 3 AM won't come back."
          {...register('nightDesk')}
        />
        <fieldset className={nightDesk ? 'grid gap-4 opacity-60 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-2'}>
          <legend className="mb-2 text-sm font-semibold text-navy-700 sm:col-span-2">
            App check-in hours (IST){nightDesk ? ' — not used while the night desk is on' : ''}
          </legend>
          <div>
            <label htmlFor={id('from')} className="block text-sm text-navy-700">First check-in</label>
            <Input id={id('from')} type="time" step={1800} className="mt-1.5" {...register('checkinFrom')} aria-invalid={!!errors.checkinFrom} />
            {errors.checkinFrom && <p role="alert" className="mt-1 text-xs text-error-700">{errors.checkinFrom.message}</p>}
          </div>
          <div>
            <label htmlFor={id('to')} className="block text-sm text-navy-700">Last check-in</label>
            <Input id={id('to')} type="time" step={1800} className="mt-1.5" {...register('checkinTo')} aria-invalid={!!errors.checkinTo} />
            {errors.checkinTo && <p role="alert" className="mt-1 text-xs text-error-700">{errors.checkinTo.message}</p>}
          </div>
        </fieldset>
        <p className="text-xs text-navy-600">
          Guests can start a stay on the hour or half hour inside these hours. Walk-ins at the desk can check in any time.
          No-show after 15–30 minutes late and check-in from 15 minutes early are set by EzyHotels.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={id('dci')} className="block text-sm text-navy-700">Usual check-in time (shown to guests)</label>
            <Input id={id('dci')} type="time" className="mt-1.5" {...register('defaultCheckinTime')} />
          </div>
          <div>
            <label htmlFor={id('dco')} className="block text-sm text-navy-700">Usual check-out time (shown to guests)</label>
            <Input id={id('dco')} type="time" className="mt-1.5" {...register('defaultCheckoutTime')} />
          </div>
        </div>
      </Panel>

      <Panel className="space-y-3">
        <PanelTitle>Front desk</PanelTitle>
        <CheckRow id={id('gid')} label="Require guest ID and room number at check-in" {...register('requireGuestId')} />
      </Panel>

      <Panel className="space-y-3">
        <PanelTitle>Managers</PanelTitle>
        <CheckRow
          id={id('rev')}
          label="Let managers see revenue and payouts"
          hint="Managers always run the desk. They can't change prices or see analytics and payouts."
          {...register('managersSeeRevenue')}
        />
      </Panel>

      <Panel className="space-y-3">
        <PanelTitle>Guest policies <span className="font-body text-[13px] font-medium text-navy-600">(shown to guests before they pay)</span></PanelTitle>
        <CheckRow id={id('couples')} label="Couples welcome (unmarried couples with valid ID)" {...register('couplesWelcome')} />
        <CheckRow id={id('local')} label="Accept guests with a local (same-city) ID" {...register('localIdAccepted')} />
        <div className="max-w-[200px]">
          <label htmlFor={id('age')} className="block text-sm font-semibold text-navy-700">Minimum guest age</label>
          <Select id={id('age')} className="mt-1.5" {...register('minGuestAge', asNumber)}>
            {MIN_AGES.map((a) => <option key={a} value={a}>{a} years</option>)}
          </Select>
        </div>
      </Panel>

      <Panel className="space-y-3">
        <PanelTitle>Notifications</PanelTitle>
        <CheckRow id={id('email')} label="Email me the day report when the desk closes the day" {...register('dailyReportEmail')} />
        <CheckRow id={id('wa')} label="WhatsApp me when a no-show is reinstated or a dispute arrives" {...register('whatsappAlerts')} />
      </Panel>

      <Panel className="space-y-3">
        <PanelTitle>Public listing</PanelTitle>
        <CheckRow
          id={id('active')}
          label={active ? 'Listing is live' : 'Listing is paused'}
          hint={active ? 'Guests can find and book your property. Untick to hide it from the app; existing bookings stay.' : 'Hidden from the guest app: no new app bookings. Walk-ins still work.'}
          {...register('isActive')}
        />
      </Panel>

      {isDirty && (
        <div role="region" aria-label="Unsaved changes" className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-white px-4 py-3 shadow-3">
          <span className="flex-1 font-semibold text-navy-900">You have unsaved changes</span>
          <Button type="button" variant="outline" onClick={() => reset(settingsToForm(settings))}>Discard</Button>
          <Button type="submit" loading={save.isPending} className="bg-[#C74800] hover:bg-primary-700">Save settings</Button>
        </div>
      )}
    </form>
  )
}

/**
 * Reception contact (from develop): the number EzyHotels uses for property
 * notifications and status updates. Saved on its own so a half-edited
 * settings form is never sent with it.
 */
function ReceptionContactPanel({ propertyId, settings }: { propertyId: string; settings: OwnerSettings }) {
  const qc = useQueryClient()
  const uid = useId()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<ReceptionContact>({
    resolver: zodResolver(receptionContactSchema),
    defaultValues: { receptionMobile: settings.receptionMobile ?? '', receptionLandline: settings.receptionLandline ?? '' },
  })
  useEffect(() => {
    reset({ receptionMobile: settings.receptionMobile ?? '', receptionLandline: settings.receptionLandline ?? '' }, { keepDirtyValues: true })
  }, [settings.receptionMobile, settings.receptionLandline, reset])
  const save = useMutation({
    mutationFn: (contacts: ReceptionContact) => ownerSettingsApi.update(propertyId, {
      receptionMobile: contacts.receptionMobile,
      receptionLandline: contacts.receptionLandline || null,
    }),
    onSuccess: (updated) => {
      qc.setQueryData(['owner-settings', propertyId], (old: OwnerSettings | undefined) => (old ? { ...old, receptionMobile: updated.receptionMobile, receptionLandline: updated.receptionLandline } : updated))
      reset({ receptionMobile: updated.receptionMobile ?? '', receptionLandline: updated.receptionLandline ?? '' })
      toast.success('Reception contact saved')
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not save the reception contact.')),
  })
  return (
    <Panel className="max-w-[820px] space-y-4" aria-labelledby={`${uid}-title`}>
      <div>
        <PanelTitle id={`${uid}-title`}>Reception contact</PanelTitle>
        <p className="mt-1 text-sm text-navy-600">EzyHotels sends property notifications and status updates to this number.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-mobile`} className="block text-sm font-semibold text-navy-700">Office Reception mobile number</label>
          <Input id={`${uid}-mobile`} type="tel" className="mt-1.5" placeholder="10-digit mobile number" aria-required="true"
            aria-invalid={!!errors.receptionMobile} {...register('receptionMobile')} />
          {errors.receptionMobile && <p className="mt-1 text-xs text-error-600">{errors.receptionMobile.message}</p>}
        </div>
        <div>
          <label htmlFor={`${uid}-landline`} className="block text-sm font-semibold text-navy-700">Reception landline number</label>
          <Input id={`${uid}-landline`} type="tel" className="mt-1.5" aria-invalid={!!errors.receptionLandline} {...register('receptionLandline')} />
          <p className="mt-1 text-xs text-navy-500">Optional. Include the STD code.</p>
          {errors.receptionLandline && <p className="mt-1 text-xs text-error-600">{errors.receptionLandline.message}</p>}
        </div>
      </div>
      <Button type="button" size="sm" onClick={handleSubmit((c) => save.mutate(c))} disabled={save.isPending}>
        {save.isPending ? 'Saving…' : 'Save reception contact'}
      </Button>
    </Panel>
  )
}

export function OwnerSettingsPage() {
  const { propertyId, isOwner } = useActiveProperty()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['owner-settings', propertyId],
    queryFn: () => ownerSettingsApi.get(propertyId as string),
    enabled: !!propertyId && isOwner,
  })

  if (!propertyId) return <NoPropertyNotice />
  if (!isOwner) return <OwnerOnlyNotice what="property settings" />

  return (
    <div className="space-y-5">
      <PageHeader title="Settings" subtitle="How stays, check-in and the desk work at this property." />
      {isLoading ? <LoadingBlock label="Loading settings" />
        : isError || !data ? <ErrorBlock>Could not load settings. Refresh the page to try again.</ErrorBlock>
          : <>
            <ReceptionContactPanel propertyId={propertyId} settings={data} />
            <SettingsFormView propertyId={propertyId} settings={data} />
            <FestivalPricesPanel propertyId={propertyId} />
          </>}
    </div>
  )
}
