import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SectionCard } from '@/components/shared/SectionCard'
import { superAdminApi, type FestivalDate } from '@/lib/api/superAdminApi'
import { apiErrorMessage } from '@/lib/api-error'
import { dateRangeLabel } from '@/lib/festival-prices'
import { festivalDateProblems, type FestivalDateDraft } from '@/lib/super-admin-rules'

const KEY = ['super-admin-festival-dates']

type Draft = FestivalDateDraft
const EMPTY: Draft = { name: '', startsOn: '', endsOn: '' }

function DateForm({
  initial,
  label,
  saving,
  onSave,
  onCancel,
}: {
  initial: Draft
  label: string
  saving: boolean
  onSave: (d: Draft) => void
  onCancel?: () => void
}) {
  const [d, setD] = useState<Draft>(initial)
  const [tried, setTried] = useState(false)
  const problems = festivalDateProblems(d)
  const field = (k: keyof Draft) => ({ value: d[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD((s) => ({ ...s, [k]: e.target.value })) })
  return (
    <form
      noValidate
      aria-label={label}
      className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (problems.length === 0) onSave({ ...d, name: d.name.trim() })
      }}
    >
      <label className="text-sm font-semibold text-navy-700">
        Festival
        <Input className="mt-1" placeholder="For example, Bonalu 2027" maxLength={80} {...field('name')} />
      </label>
      <label className="text-sm font-semibold text-navy-700">
        First day
        <Input className="mt-1" type="date" {...field('startsOn')} />
      </label>
      <label className="text-sm font-semibold text-navy-700">
        Last day
        <Input className="mt-1" type="date" min={d.startsOn || undefined} {...field('endsOn')} />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : label}</Button>
        {onCancel && <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
      {tried && problems.length > 0 && (
        <ul role="alert" className="space-y-0.5 rounded-[10px] bg-error-50 px-3 py-2 text-sm text-error-700 sm:col-span-4">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
    </form>
  )
}

/**
 * Super admin: the festival dates every hotel can switch on for festival
 * prices. A hotel that already switched one on keeps its own copy of the
 * dates, so editing or removing a festival here changes only what hotels see
 * from now on.
 */
export function FestivalDatesPanel() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)
  const { data, isLoading, isError } = useQuery({ queryKey: KEY, queryFn: superAdminApi.listFestivalDates })
  const refresh = (msg: string) => {
    toast.success(msg)
    setEditing(null)
    void qc.invalidateQueries({ queryKey: KEY })
  }
  const fail = (err: unknown) => toast.error(apiErrorMessage(err, 'Could not save the festival. Please try again.'))
  const create = useMutation({
    mutationFn: superAdminApi.createFestivalDate,
    onSuccess: () => { setFormKey((k) => k + 1); refresh('Festival added') },
    onError: fail,
  })
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof superAdminApi.updateFestivalDate>[1] }) => superAdminApi.updateFestivalDate(id, body),
    onSuccess: () => refresh('Festival saved'),
    onError: fail,
  })
  const remove = useMutation({ mutationFn: superAdminApi.removeFestivalDate, onSuccess: () => refresh('Festival removed'), onError: fail })
  const busy = create.isPending || update.isPending || remove.isPending

  return (
    <SectionCard title="Festival dates" subtitle="Hotels switch these on for festival prices. Hotels that already switched one on keep their own dates.">
      <div className="space-y-4" data-testid="festival-dates-panel">
        <DateForm key={formKey} initial={EMPTY} label="Add festival" saving={create.isPending} onSave={(d) => create.mutate(d)} />
        {isLoading && <p className="text-sm text-navy-500">Loading festivals…</p>}
        {isError && <p role="alert" className="text-sm text-error-700">Could not load the festivals. Refresh the page to try again.</p>}
        {data && data.length === 0 && <p className="text-sm text-navy-500">No festivals yet.</p>}
        {data && data.length > 0 && (
          <ul className="divide-y divide-border" aria-label="Festival dates">
            {data.map((f: FestivalDate) => (
              <li key={f.id} className="py-3" aria-label={f.name}>
                {editing === f.id ? (
                  <DateForm
                    initial={{ name: f.name, startsOn: f.startsOn, endsOn: f.endsOn }}
                    label={`Save ${f.name}`}
                    saving={update.isPending}
                    onCancel={() => setEditing(null)}
                    onSave={(d) => update.mutate({ id: f.id, body: d })}
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-navy-900">
                        {f.name}
                        {!f.isActive && <span className="ml-2 text-xs font-semibold text-navy-500">Hidden from hotels</span>}
                      </p>
                      <p className="text-sm text-navy-600">{dateRangeLabel(f.startsOn, f.endsOn)}</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setEditing(f.id)} aria-label={`Edit ${f.name}`}>Edit</Button>
                    <Button type="button" size="sm" variant="outline" disabled={busy}
                      onClick={() => update.mutate({ id: f.id, body: { isActive: !f.isActive } })}
                      aria-label={`${f.isActive ? 'Hide' : 'Show'} ${f.name}`}>
                      {f.isActive ? 'Hide' : 'Show'}
                    </Button>
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => remove.mutate(f.id)} aria-label={`Remove ${f.name}`}>Remove</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  )
}
