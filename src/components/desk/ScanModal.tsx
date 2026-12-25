import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deskApi, deskKeys, type DeskBooking } from '@/lib/api/desk'
import { apiErrorMessage } from '@/lib/api-error'
import { roomTypeLabel } from '@/lib/desk/labels'
import { canCheckIn, checkInOpensAt, isDue, isUnpaid } from '@/lib/desk/status'
import { formatISTTime } from '@/lib/ist'
import { Field, FormError, deskInputClass } from './DeskUi'

interface ScanModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  propertyId: string
  now: number
  onFound: (booking: DeskBooking, qrCode?: string) => void
}

/**
 * QR check-in. Desk scanners type the QR value and press Enter, so a text box
 * is all we need (no camera library). The server decides whether the QR is
 * valid here and now; its message is shown word for word.
 */
export function ScanModal({ open, onOpenChange, propertyId, now, onFound }: ScanModalProps) {
  const [code, setCode] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) { setCode(''); setQ(''); setError(null) }
  }, [open])

  const scan = useMutation({
    mutationFn: (qr: string) => deskApi.scan(propertyId, qr),
    onSuccess: (res, qr) => onFound(res.booking, qr),
    onError: (err) => setError(apiErrorMessage(err, 'This QR could not be checked. Try typing the booking ref instead.')),
  })

  const term = q.trim()
  const { data: hits = [], isFetching } = useQuery({
    queryKey: deskKeys.search(propertyId, term),
    queryFn: () => deskApi.search(propertyId, term),
    enabled: open && term.length >= 2,
  })
  const arrivals = hits.filter((b) => isDue(b) || b.status === 'no_show')

  const hitAction = (b: DeskBooking): string => {
    if (canCheckIn(b, now)) return 'Check in'
    if (b.status === 'no_show') return 'No-show — reinstate first'
    if (isUnpaid(b)) return 'Unpaid'
    return `Opens ${formatISTTime(checkInOpensAt(b))}`
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto p-5 sm:p-6">
        <DialogHeader className="mb-0 pr-6">
          <DialogTitle>Scan QR to check in</DialogTitle>
          <DialogDescription>Scan the guest’s QR with the desk scanner, or type the code.</DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            const v = code.trim()
            if (!v) { setError('Scan or type the QR code first.'); return }
            setError(null)
            scan.mutate(v)
          }}
        >
          <Field label="QR code">
            <Input className={deskInputClass} autoFocus autoComplete="off" value={code} onChange={(e) => { setCode(e.target.value); setError(null) }} />
          </Field>
          <FormError message={error} />
          <Button type="submit" loading={scan.isPending} className="bg-primary-700 hover:bg-primary-800">Check QR</Button>
        </form>

        <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4">
          <Field label="QR not working? Type booking ref, phone or name">
            <Input className={deskInputClass} type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          </Field>
          {term.length >= 2 && !isFetching && arrivals.length === 0 && (
            <p className="text-sm text-navy-600">No arrival matches. Try the last 4 digits of the phone or the EZ- number.</p>
          )}
          <ul className="flex flex-col gap-1.5">
            {arrivals.map((b) => {
              const can = canCheckIn(b, now)
              return (
                <li key={b.id} className="flex items-center justify-between gap-3 rounded-[10px] border border-border px-3 py-2">
                  <span className="flex min-w-0 flex-col">
                    <b className="truncate text-sm text-navy-900">{b.guestName ?? 'Guest'}</b>
                    <span className="text-xs text-navy-600">
                      {b.bookingRef} · {roomTypeLabel(b.roomType, b.roomTypeName)} · {formatISTTime(b.checkInAt)}
                    </span>
                  </span>
                  {can ? (
                    <Button type="button" size="sm" className="bg-primary-700 hover:bg-primary-800" onClick={() => onFound(b)}>Check in</Button>
                  ) : (
                    <span className="text-xs font-semibold text-navy-600">{hitAction(b)}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
