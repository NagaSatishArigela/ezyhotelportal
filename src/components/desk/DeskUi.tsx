import { forwardRef } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DeskBooking } from '@/lib/api/desk'
import { ACTION_TONE_CLASS, STATE_LABEL, STATE_PILL_CLASS, deskState, type NextActionTone } from '@/lib/desk/status'

export function StatusPill({ booking, now, className }: { booking: DeskBooking; now: number; className?: string }) {
  const s = deskState(booking, now)
  return (
    <span className={cn('inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold', STATE_PILL_CLASS[s], className)}>
      {STATE_LABEL[s]}
    </span>
  )
}

export function WalkInBadge({ className }: { className?: string }) {
  return (
    <span className={cn('inline-block rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold text-primary-800', className)}>
      Walk-in
    </span>
  )
}

export function Panel({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-xl border border-border bg-white', className)} {...props} />
}

export function SectionLabel({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-xs font-semibold uppercase tracking-wider text-navy-500', className)} {...props} />
}

export const ActionButton = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { tone: NextActionTone }>(
  ({ tone, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn(
        'inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-[10px] px-4 text-sm font-semibold transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:opacity-50',
        ACTION_TONE_CLASS[tone],
        className,
      )}
      {...props}
    />
  ),
)
ActionButton.displayName = 'ActionButton'

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-[10px] border border-error-300 bg-error-50 px-3 py-2 text-sm font-medium text-error-800">
      {message}
    </p>
  )
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5 text-[13px] font-semibold text-navy-700', className)}>
      {label}
      {children}
      {hint && <span className="text-xs font-normal text-navy-500">{hint}</span>}
    </label>
  )
}

export const CheckRow = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { children: React.ReactNode }>(
  ({ children, className, ...props }, ref) => (
    <label className={cn('flex cursor-pointer items-start gap-2.5 text-sm text-navy-800', className)}>
      <input ref={ref} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-primary-700" {...props} />
      <span>{children}</span>
    </label>
  ),
)
CheckRow.displayName = 'CheckRow'

/** Small native controls sized for a dense desk screen. */
export const deskInputClass = 'h-11 text-sm px-3'
export const nativeSelectClass =
  'h-11 w-full rounded-[10px] border border-border bg-white px-3 text-sm text-navy-900 outline-none focus:border-primary-600 focus:shadow-[0_0_0_3px_rgba(240,90,0,0.15)]'

interface DeskDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  children?: React.ReactNode
  error?: string | null
  confirmLabel: string
  confirmTone?: 'brand' | 'danger' | 'dark'
  onConfirm: () => void
  busy?: boolean
  confirmDisabled?: boolean
  wide?: boolean
}

/** Modal with the desk's standard layout: title, body, inline error, Cancel + confirm. */
export function DeskDialog({
  open, onOpenChange, title, description, children, error, confirmLabel, confirmTone = 'brand',
  onConfirm, busy, confirmDisabled, wide,
}: DeskDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('max-h-[92vh] overflow-y-auto p-5 sm:p-6', wide ? 'max-w-2xl' : 'max-w-md')}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            onConfirm()
          }}
          className="flex flex-col gap-4"
        >
          <DialogHeader className="mb-0 pr-6">
            <DialogTitle>{title}</DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title}</DialogDescription>
            )}
          </DialogHeader>
          {children}
          <FormError message={error} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={busy}
              disabled={confirmDisabled}
              className={cn(
                confirmTone === 'brand' && 'bg-primary-700 hover:bg-primary-800',
                confirmTone === 'danger' && 'bg-error-700 hover:bg-error-800',
                confirmTone === 'dark' && 'bg-navy-900 hover:bg-navy-800',
              )}
            >
              {confirmLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

