import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Small building blocks shared by the owner pages, styled after the UX
 * prototype: white panels with a 14px radius, Sora headings, navy text and
 * the brand orange (#C74800 actions / #F05A00 primary).
 */

/**
 * The partner shell's header already shows the page title as the page's one
 * h1, so this renders only the subtitle and the page's buttons. `title` is
 * kept for callers and used as the section's accessible name.
 */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  if (!subtitle && !actions) return null
  return (
    <div aria-label={title} role="group" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {subtitle && <p className="max-w-2xl text-sm text-navy-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ children, className, ...rest }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn('rounded-[14px] border border-border bg-white p-5 shadow-1', className)} {...rest}>
      {children}
    </section>
  )
}

export function PanelTitle({ children, id, className }: { children: React.ReactNode; id?: string; className?: string }) {
  return <h2 id={id} className={cn('font-display text-base font-bold text-navy-900', className)}>{children}</h2>
}

type ChipTone = 'green' | 'amber' | 'red' | 'grey' | 'navy'

const CHIP_TONE: Record<ChipTone, string> = {
  green: 'bg-success-50 text-success-700',
  amber: 'bg-warning-50 text-[#92400E]',
  red: 'bg-error-50 text-error-700',
  grey: 'bg-navy-100 text-navy-600',
  navy: 'bg-navy-900 text-white',
}

export function StatusChip({ tone, children, className }: { tone: ChipTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold', CHIP_TONE[tone], className)}>
      {children}
    </span>
  )
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="h-40 animate-pulse rounded-[14px] bg-navy-100/60">
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function ErrorBlock({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-[12px] bg-error-50 px-4 py-3 text-sm font-semibold text-error-700">
      {children}
    </div>
  )
}

export function NoPropertyNotice() {
  return (
    <Panel>
      <p className="text-sm text-navy-600">Pick a property first. Use the property switcher at the top, or open All properties.</p>
    </Panel>
  )
}

/** Shown to managers and staff on owner-only pages (the server refuses them too). */
export function OwnerOnlyNotice({ what }: { what: string }) {
  return (
    <Panel className="flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-navy-100 text-navy-600">
        <Lock size={16} aria-hidden />
      </span>
      <div>
        <PanelTitle>Only the owner can see {what}</PanelTitle>
        <p className="mt-1 text-sm text-navy-600">Ask the property owner if you need something changed here.</p>
      </div>
    </Panel>
  )
}
