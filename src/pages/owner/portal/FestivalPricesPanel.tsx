import { useId, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { festivalPricesApi, type FestivalPricesView, type FestivalRule } from '@/lib/api/festivalPrices'
import { apiErrorMessage } from '@/lib/api-error'
import {
  type FestivalFormValues,
  changeLabel,
  emptyFestivalForm,
  dateRangeLabel,
  festivalFormProblems,
  formToInput,
  previewFestival,
  priceChangeLine,
  ruleToForm,
} from '@/lib/festival-prices'
import { ErrorBlock, LoadingBlock, Panel, PanelTitle, StatusChip } from './owner-ui'

type Editing = { kind: 'new' } | { kind: 'edit'; rule: FestivalRule } | null

function FestivalForm({
  view,
  initial,
  saving,
  submitLabel,
  serverError,
  onCancel,
  onSubmit,
}: {
  view: FestivalPricesView
  initial: FestivalFormValues
  saving: boolean
  submitLabel: string
  serverError: string | null
  onCancel: () => void
  onSubmit: (v: FestivalFormValues) => void
}) {
  const uid = useId()
  const id = (n: string) => `${uid}-${n}`
  const [v, setV] = useState<FestivalFormValues>(initial)
  const [tried, setTried] = useState(false)
  const set = <K extends keyof FestivalFormValues>(k: K, value: FestivalFormValues[K]) => setV((s) => ({ ...s, [k]: value }))
  const room = view.roomTypes.find((r) => r.id === v.roomTypeId) ?? null
  const limits = { maxRaisePct: view.maxRaisePct, presetPercents: view.presetPercents }
  const choices = view.presetPercents.filter((p) => p <= view.maxRaisePct)
  const problems = festivalFormProblems(v, view.today, room, limits)
  const covered = v.roomTypeId ? view.roomTypes.filter((r) => r.id === v.roomTypeId) : view.roomTypes
  const preview = problems.length === 0
    ? covered.map((r) => ({ name: r.name, line: priceChangeLine(r, previewFestival(r, formToInput(v), view.maxRaisePct)) }))
    : []

  return (
    <form
      noValidate
      aria-label={submitLabel}
      className="space-y-3 rounded-[12px] border border-border bg-navy-50/40 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (problems.length === 0) onSubmit(v)
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={id('name')} className="block text-sm font-semibold text-navy-700">Name</label>
          <Input id={id('name')} className="mt-1.5" placeholder="For example, Diwali weekend" maxLength={80}
            value={v.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <label htmlFor={id('from')} className="block text-sm font-semibold text-navy-700">First day</label>
          <Input id={id('from')} type="date" className="mt-1.5" min={view.today} value={v.startsOn}
            onChange={(e) => set('startsOn', e.target.value)} />
        </div>
        <div>
          <label htmlFor={id('to')} className="block text-sm font-semibold text-navy-700">Last day</label>
          <Input id={id('to')} type="date" className="mt-1.5" min={v.startsOn || view.today} value={v.endsOn}
            onChange={(e) => set('endsOn', e.target.value)} />
        </div>
        <div>
          <label htmlFor={id('rooms')} className="block text-sm font-semibold text-navy-700">Rooms</label>
          <Select id={id('rooms')} className="mt-1.5" value={v.roomTypeId} onChange={(e) => {
            const next = e.target.value
            setV((s) => ({ ...s, roomTypeId: next, ...(next || s.mode === 'percent' ? {} : { mode: 'percent' as const, percent: choices[0] != null ? String(choices[0]) : '' }) }))
          }}>
            <option value="">Every room type</option>
            {view.roomTypes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="block text-sm font-semibold text-navy-700">Festival price</legend>
          <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Festival price">
            {choices.map((p) => {
              const on = v.mode === 'percent' && v.percent === String(p)
              return (
                <button key={p} type="button" role="radio" aria-checked={on}
                  onClick={() => setV((s) => ({ ...s, mode: 'percent', percent: String(p) }))}
                  className={on ? 'rounded-full border-2 border-primary-600 bg-primary-50 px-4 py-1.5 text-sm font-semibold text-navy-900' : 'rounded-full border border-border bg-white px-4 py-1.5 text-sm text-navy-700 hover:border-navy-300'}>
                  {p}% more
                </button>
              )
            })}
            <button type="button" role="radio" aria-checked={v.mode === 'fixed'} disabled={!v.roomTypeId}
              onClick={() => set('mode', 'fixed')}
              className={v.mode === 'fixed' ? 'rounded-full border-2 border-primary-600 bg-primary-50 px-4 py-1.5 text-sm font-semibold text-navy-900' : 'rounded-full border border-border bg-white px-4 py-1.5 text-sm text-navy-700 hover:border-navy-300 disabled:opacity-50'}>
              My own price
            </button>
          </div>
          <p className="mt-1 text-xs text-navy-500">
            {v.roomTypeId ? `Your own price can be at most ${view.maxRaisePct}% above normal.` : 'To set your own price, pick one room type.'}
          </p>
        </fieldset>
        {v.mode === 'fixed' && (
          <>
            <div>
              <label htmlFor={id('hourly')} className="block text-sm font-semibold text-navy-700">Festival price per hour (₹)</label>
              <Input id={id('hourly')} type="number" inputMode="numeric" className="mt-1.5" min={1}
                placeholder={room?.hourlyRatePaise != null ? `Normal ₹${room.hourlyRatePaise / 100}` : 'Not sold by the hour'}
                disabled={room?.hourlyRatePaise == null} value={v.hourlyRupees} onChange={(e) => set('hourlyRupees', e.target.value)} />
            </div>
            <div>
              <label htmlFor={id('day')} className="block text-sm font-semibold text-navy-700">Festival price per day (₹)</label>
              <Input id={id('day')} type="number" inputMode="numeric" className="mt-1.5" min={1}
                placeholder={room?.fulldayRatePaise != null ? `Normal ₹${room.fulldayRatePaise / 100}` : 'No day price'}
                disabled={room?.fulldayRatePaise == null} value={v.dayRupees} onChange={(e) => set('dayRupees', e.target.value)} />
            </div>
          </>
        )}
      </div>

      {tried && problems.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-[10px] bg-error-50 px-3 py-2 text-sm text-error-700">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {serverError && (!tried || problems.length === 0) && (
        <p role="alert" className="rounded-[10px] bg-error-50 px-3 py-2 text-sm text-error-700">{serverError}</p>
      )}
      {preview.length > 0 && (
        <div className="rounded-[10px] bg-white px-3 py-2 text-sm text-navy-700" data-testid="festival-preview">
          <p className="font-semibold text-navy-900">Guests will pay</p>
          <ul className="mt-1 space-y-0.5">
            {preview.map((p) => <li key={p.name}>{p.name}: {p.line}</li>)}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : submitLabel}</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function RuleRow({
  rule,
  readOnly,
  busy,
  onEdit,
  onToggle,
  onRemove,
}: {
  rule: FestivalRule
  readOnly: boolean
  busy: boolean
  onEdit: () => void
  onToggle: () => void
  onRemove: () => void
}) {
  return (
    <li className="space-y-1.5 border-t border-border pt-3 first:border-t-0 first:pt-0" aria-label={rule.name}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-navy-900">{rule.name}</p>
        {!rule.isActive && <StatusChip tone="grey">Off</StatusChip>}
      </div>
      <p className="text-sm text-navy-600">
        {dateRangeLabel(rule.startsOn, rule.endsOn)} · {rule.roomTypeName ?? 'Every room type'} · {changeLabel(rule)}
      </p>
      <ul className="text-sm text-navy-700">
        {rule.prices.map((p) => <li key={p.roomTypeId}>{p.name}: {priceChangeLine(p.normal, p.festival)}</li>)}
      </ul>
      {!readOnly && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={busy} aria-label={`Edit ${rule.name}`}>Edit</Button>
          <Button type="button" size="sm" variant="outline" onClick={onToggle} disabled={busy} aria-label={`${rule.isActive ? 'Turn off' : 'Turn on'} ${rule.name}`}>
            {rule.isActive ? 'Turn off' : 'Turn on'}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onRemove} disabled={busy} aria-label={`Remove ${rule.name}`}>Remove</Button>
        </div>
      )}
    </li>
  )
}

/**
 * Festival prices: the owner raises or lowers prices for set dates, from
 * ready-made Indian festivals or their own. Replaces the old onboarding
 * "Smart pricing" card. The server prices every booking by its check-in date
 * and each booking keeps the price it was made at.
 */
export function FestivalPricesPanel({ propertyId, readOnly = false }: { propertyId: string; readOnly?: boolean }) {
  const uid = useId()
  const qc = useQueryClient()
  const key = useMemo(() => ['festival-prices', propertyId], [propertyId])
  const [editing, setEditingState] = useState<Editing>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  // The owner's tick shows at once while it saves, instead of jumping back until the list reloads.
  const [presetPending, setPresetPending] = useState<Record<string, boolean>>({})
  const setEditing = (e: Editing) => { setServerError(null); setEditingState(e) }
  const { data, isLoading, isError } = useQuery({ queryKey: key, queryFn: () => festivalPricesApi.list(propertyId) })

  const done = (msg: string) => {
    toast.success(msg)
    setEditing(null)
    void qc.invalidateQueries({ queryKey: key })
  }
  const fail = (err: unknown) => {
    const msg = apiErrorMessage(err, 'Could not save the festival price. Please try again.')
    setServerError(msg)
    toast.error(msg)
  }

  const create = useMutation({ mutationFn: (v: FestivalFormValues) => festivalPricesApi.create(propertyId, formToInput(v)), onSuccess: () => done('Festival price added'), onError: fail })
  const update = useMutation({
    mutationFn: ({ ruleId, body }: { ruleId: string; body: Parameters<typeof festivalPricesApi.update>[2] }) => festivalPricesApi.update(propertyId, ruleId, body),
    onSuccess: () => done('Festival price saved'),
    onError: fail,
  })
  const remove = useMutation({ mutationFn: (ruleId: string) => festivalPricesApi.remove(propertyId, ruleId), onSuccess: () => done('Festival price removed'), onError: fail })
  const preset = useMutation({
    mutationFn: async ({ key: k, on }: { key: string; on: boolean }): Promise<void> => {
      if (on) await festivalPricesApi.enablePreset(propertyId, k)
      else await festivalPricesApi.disablePreset(propertyId, k)
    },
    onMutate: (vars) => setPresetPending((s) => ({ ...s, [vars.key]: vars.on })),
    onSuccess: async (_r, vars) => {
      toast.success(vars.on ? 'Festival switched on' : 'Festival switched off')
      setEditing(null)
      await qc.invalidateQueries({ queryKey: key })
    },
    onError: fail,
    onSettled: (_r, _e, vars) => setPresetPending((s) => {
      const next = { ...s }
      delete next[vars.key]
      return next
    }),
  })
  const busy = create.isPending || update.isPending || remove.isPending || preset.isPending

  return (
    <Panel className="max-w-[820px] space-y-4" aria-labelledby={`${uid}-title`}>
      <div>
        <PanelTitle id={`${uid}-title`}>Festival prices</PanelTitle>
        <p className="mt-1 text-sm text-navy-600">
          Raise or lower prices for set dates. Guests see the festival price before they book, and a booking keeps the price it was made at.
          A festival price can be at most {data ? data.maxRaisePct : 50}% above normal, and a stay never costs more than that day's full-day price.
        </p>
      </div>

      {isLoading ? <LoadingBlock label="Loading festival prices" />
        : isError || !data ? <ErrorBlock>Could not load festival prices. Refresh the page to try again.</ErrorBlock>
          : (
            <>
              {data.presets.length > 0 && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-navy-700">
                    Ready-made festivals{data.defaultPresetPercent != null ? ` (every room type, ${data.defaultPresetPercent}% more, you can change it after)` : ''}
                  </legend>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {data.presets.map((p) => (
                      <li key={p.key} className="flex items-start gap-3 rounded-[10px] border border-border px-3 py-2">
                        <input
                          id={`${uid}-preset-${p.key}`}
                          type="checkbox"
                          className="mt-0.5 h-[20px] w-[20px] shrink-0 accent-[#C74800]"
                          checked={presetPending[p.key] ?? p.enabled}
                          disabled={readOnly || busy}
                          onChange={(e) => preset.mutate({ key: p.key, on: e.target.checked })}
                        />
                        <label htmlFor={`${uid}-preset-${p.key}`} className="min-w-0 text-sm">
                          <span className="block font-semibold text-navy-900">{p.name}</span>
                          <span className="block text-navy-600">{dateRangeLabel(p.startsOn, p.endsOn)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-navy-500">Some festivals fall a day apart in different states. Edit the dates to match yours.</p>
                </fieldset>
              )}

              <div className="space-y-3">
                <p className="text-sm font-semibold text-navy-700">Your festival prices</p>
                {data.rules.length === 0 ? (
                  <p className="text-sm text-navy-600">None yet. Switch on a festival above or add your own dates.</p>
                ) : (
                  <ul className="space-y-3" aria-label="Your festival prices">
                    {data.rules.map((r) =>
                      editing?.kind === 'edit' && editing.rule.id === r.id ? (
                        <li key={r.id}>
                          <FestivalForm view={data} initial={ruleToForm(r, data.presetPercents[0] ?? null)} saving={update.isPending} submitLabel={`Save ${r.name}`} serverError={serverError}
                            onCancel={() => setEditing(null)}
                            onSubmit={(v) => { setServerError(null); update.mutate({ ruleId: r.id, body: formToInput(v) }) }} />
                        </li>
                      ) : (
                        <RuleRow key={r.id} rule={r} readOnly={readOnly} busy={busy}
                          onEdit={() => setEditing({ kind: 'edit', rule: r })}
                          onToggle={() => update.mutate({ ruleId: r.id, body: { isActive: !r.isActive } })}
                          onRemove={() => remove.mutate(r.id)} />
                      ),
                    )}
                  </ul>
                )}
              </div>

              {!readOnly && (editing?.kind === 'new' ? (
                <FestivalForm view={data} initial={emptyFestivalForm(data.presetPercents.filter((p) => p <= data.maxRaisePct))} saving={create.isPending} submitLabel="Add festival price" serverError={serverError}
                  onCancel={() => setEditing(null)} onSubmit={(v) => { setServerError(null); create.mutate(v) }} />
              ) : (
                <Button type="button" size="sm" variant="outline" onClick={() => setEditing({ kind: 'new' })} disabled={busy}>
                  Add your own dates
                </Button>
              ))}
              {readOnly && <p className="text-xs text-navy-500">Only the owner can change festival prices.</p>}
            </>
          )}
    </Panel>
  )
}
