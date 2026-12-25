import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { superAdminApi } from '@/lib/api/superAdminApi'
import { apiErrorMessage } from '@/lib/api-error'
import { parseCommission } from '@/lib/super-admin-rules'


/**
 * Super admin: one hotel's own commission rate for app bookings. Empty means
 * the platform default. Bookings already made keep their commission.
 */
export function HotelCommissionEditor({
  hotel,
  close,
}: {
  hotel: { id: string; name: string; commissionPct?: number | null }
  close: () => void
}) {
  const qc = useQueryClient()
  const [text, setText] = useState(hotel.commissionPct == null ? '' : String(hotel.commissionPct))
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (pct: number | null) => superAdminApi.setHotelCommission(hotel.id, pct),
    onSuccess: (r) => {
      toast.success(r.commissionPct == null ? `${hotel.name} now uses the platform rate` : `${hotel.name} commission set to ${r.commissionPct}%`)
      void qc.invalidateQueries({ queryKey: ['platform-directory'] })
      close()
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not save the rate. Please try again.')),
  })
  const submit = (value: string) => {
    const parsed = parseCommission(value)
    if (typeof parsed === 'string') { setError(parsed); return }
    setError(null)
    save.mutate(parsed)
  }
  return (
    <form
      noValidate
      aria-label={`Commission for ${hotel.name}`}
      className="flex flex-wrap items-end gap-2 border p-4"
      onSubmit={(e) => { e.preventDefault(); submit(text) }}
    >
      <label className="text-sm font-semibold text-navy-700">
        Commission for {hotel.name} (%)
        <Input className="mt-1 w-32" inputMode="decimal" placeholder="Platform rate" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <Button type="submit" size="sm" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save rate'}</Button>
      <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => { setText(''); submit('') }}>Use platform rate</Button>
      <Button type="button" size="sm" variant="outline" onClick={close}>Cancel</Button>
      <p className="w-full text-xs text-navy-500">Leave empty for the platform rate. Bookings already made keep their commission.</p>
      {error && <p role="alert" className="w-full text-sm text-error-700">{error}</p>}
    </form>
  )
}
