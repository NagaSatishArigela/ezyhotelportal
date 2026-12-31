import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight, Ellipsis, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { BadgeTone, Label } from '@/lib/directory-labels'
import { useIsPhone } from '@/hooks/useListHelpers'

/**
 * The one list design for the super admin's lists: header, tabs with counts,
 * search and sort, a table on wide screens and cards on phones, a row menu,
 * confirm dialogs and a side panel for details.
 */

// ── Layout ────────────────────────────────────────────────────────────────

export function ListHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-navy-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}

export interface TabDef<K extends string> {
  key: K
  label: string
  count?: number
}

/** Tabs with counts. Counts are hidden when the server doesn't send them. */
export function ListTabs<K extends string>({ tabs, value, onChange, label }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    // The line sits on a wrapper, so the scrolling row needs no vertical overflow (no stray scroll arrow).
    <div className="border-b border-border">
      <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto overflow-y-hidden">
        {tabs.map((t) => {
          const active = t.key === value
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.key)}
              className={cn(
                'flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors',
                active ? 'border-primary-600 text-primary-700' : 'border-transparent text-navy-500 hover:text-navy-900',
              )}
            >
              {t.label}
              {t.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums',
                    active ? 'bg-primary-50 text-primary-700' : 'bg-navy-100 text-navy-500',
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <div className="min-w-0 flex-1 sm:max-w-md">
      <Input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        prefix={<Search size={16} aria-hidden />}
        className="h-11"
      />
    </div>
  )
}

export function SortSelect<K extends string>({ value, onChange, options }: { value: K; onChange: (v: K) => void; options: { key: K; label: string }[] }) {
  return (
    <div className="w-full sm:w-48">
      <Select aria-label="Sort by" value={value} onChange={(e) => onChange(e.target.value as K)} className="[&_select]:h-11">
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  )
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">{children}</div>
}

// ── Small pieces ──────────────────────────────────────────────────────────

export function StatusBadge({ value }: { value: Label }) {
  return (
    <Badge variant={value.tone} dot className="whitespace-nowrap">
      {value.label}
    </Badge>
  )
}

export function Chip({ children, tone = 'grey', title }: { children: React.ReactNode; tone?: BadgeTone; title?: string }) {
  return (
    <Badge variant={tone} className="whitespace-nowrap font-medium" title={title}>
      {children}
    </Badge>
  )
}

export function Avatar({ text }: { text: string }) {
  return (
    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-700">
      {text}
    </span>
  )
}

/** Name over a quieter second line, with an optional avatar. */
export function TwoLine({ title, subtitle, avatar, muted }: { title: React.ReactNode; subtitle?: React.ReactNode; avatar?: string; muted?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatar && <Avatar text={avatar} />}
      <div className="min-w-0">
        <p className={cn('truncate font-semibold', muted ? 'italic text-navy-400' : 'text-navy-900')}>{title}</p>
        {subtitle && <p className="truncate text-xs text-navy-500">{subtitle}</p>}
      </div>
    </div>
  )
}

// ── Row menu ──────────────────────────────────────────────────────────────

export interface RowAction {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Draws a line above this action. */
  separated?: boolean
}

export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  if (!actions.length) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          className="flex h-9 w-9 items-center justify-center rounded-md text-navy-500 hover:bg-navy-100 hover:text-navy-900 focus:outline-none focus:ring-2 focus:ring-primary-600"
        >
          <Ellipsis size={18} aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {actions.map((a) => (
          <span key={a.label}>
            {a.separated && <DropdownMenuSeparator />}
            <DropdownMenuItem
              disabled={a.disabled}
              onSelect={a.onSelect}
              className={cn(a.danger && 'text-error-700 focus:text-error-700')}
            >
              {a.label}
            </DropdownMenuItem>
          </span>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ── Table / cards ─────────────────────────────────────────────────────────

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => React.ReactNode
  className?: string
  /** On phones: the card's title, the line under it, a labelled line, or left out. */
  phone?: 'title' | 'subtitle' | 'line' | 'hidden'
}

interface DataTableProps<T> {
  caption: string
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  empty: { title: string; description?: string }
  onOpen?: (row: T) => void
  openLabel?: (row: T) => string
  menu?: (row: T) => React.ReactNode
  testId?: string
}

export function DataTable<T>(props: DataTableProps<T>) {
  const phone = useIsPhone()
  const { rows, loading, error, empty } = props
  if (loading && !rows) return <LoadingRows />
  if (error)
    return (
      <div role="alert" className="rounded-lg border border-error-200 bg-error-50 p-6 text-center">
        <p className="font-semibold text-error-700">This list didn't load.</p>
        {props.onRetry && (
          <Button size="sm" variant="outline" className="mt-3" onClick={props.onRetry}>
            Try again
          </Button>
        )}
      </div>
    )
  if (!rows?.length)
    return (
      <div className="rounded-lg border border-dashed border-border bg-white px-6 py-12 text-center">
        <p className="font-semibold text-navy-800">{empty.title}</p>
        {empty.description && <p className="mt-1 text-sm text-navy-500">{empty.description}</p>}
      </div>
    )
  return phone ? <Cards {...props} rows={rows} /> : <Table {...props} rows={rows} />
}

function LoadingRows() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  )
}

function Table<T>({ caption, columns, rows, rowKey, onOpen, openLabel, menu, testId }: DataTableProps<T> & { rows: T[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-white shadow-sm" data-testid={testId}>
      <table className="w-full min-w-[760px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-navy-50 text-xs font-bold uppercase tracking-wider text-navy-500">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('px-4 py-3', c.className)}>
                {c.header}
              </th>
            ))}
            {menu && (
              <th scope="col" className="w-12 px-2 py-3">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={cn('align-middle', onOpen && 'cursor-pointer hover:bg-navy-50')}
              onClick={onOpen ? () => onOpen(row) : undefined}
            >
              {columns.map((c, i) => (
                <td key={c.key} className={cn('px-4 py-3', c.className)}>
                  {i === 0 && onOpen ? (
                    <button
                      type="button"
                      className="block max-w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 rounded"
                      aria-label={openLabel?.(row)}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen(row)
                      }}
                    >
                      {c.cell(row)}
                    </button>
                  ) : (
                    c.cell(row)
                  )}
                </td>
              ))}
              {menu && (
                <td className="px-2 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  {menu(row)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cards<T>({ caption, columns, rows, rowKey, onOpen, openLabel, menu, testId }: DataTableProps<T> & { rows: T[] }) {
  const title = columns.find((c) => c.phone === 'title') ?? columns[0]
  const subtitle = columns.find((c) => c.phone === 'subtitle')
  const lines = columns.filter((c) => c !== title && c !== subtitle && c.phone !== 'hidden')
  return (
    <ul aria-label={caption} className="space-y-2" data-testid={testId}>
      {rows.map((row) => (
        <li key={rowKey(row)} className="rounded-lg border border-border bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              aria-label={openLabel?.(row)}
              onClick={onOpen ? () => onOpen(row) : undefined}
            >
              {title.cell(row)}
            </button>
            {subtitle && <div className="shrink-0">{subtitle.cell(row)}</div>}
            {menu?.(row)}
          </div>
          {lines.length > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              {lines.map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-400">{c.header}</dt>
                  <dd className="mt-0.5 min-w-0 text-navy-700">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          )}
        </li>
      ))}
    </ul>
  )
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const last = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-navy-500">
      <p>
        Showing <span className="font-semibold text-navy-800">{from}–{to}</span> of{' '}
        <span className="font-semibold text-navy-800">{total}</span>
      </p>
      {last > 1 && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
            <ChevronLeft size={16} aria-hidden /> Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= last} onClick={() => onPage(page + 1)} aria-label="Next page">
            Next <ChevronRight size={16} aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}

// ── Dialogs ───────────────────────────────────────────────────────────────

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description: React.ReactNode
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  children?: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** A panel that slides in from the right with one record's details. */
export function SidePanel({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  wide,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  subtitle?: React.ReactNode
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-900/40" />
        <DialogPrimitive.Content
          className={cn(
            'fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-white shadow-4 focus:outline-none',
            wide ? 'sm:max-w-2xl' : 'sm:max-w-lg',
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="truncate font-display text-lg font-bold text-navy-900">{title}</DialogPrimitive.Title>
              {subtitle ? (
                <DialogPrimitive.Description asChild>
                  <div className="mt-1 text-sm text-navy-500">{subtitle}</div>
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">Details</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close className="rounded-md p-1 text-navy-400 hover:text-navy-700 focus:outline-none focus:ring-2 focus:ring-primary-600">
              <X size={18} aria-hidden />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-400">{title}</h3>
      {children}
    </section>
  )
}

export function Facts({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-navy-400">{i.label}</dt>
          <dd className="mt-0.5 break-words font-medium text-navy-800">{i.value}</dd>
        </div>
      ))}
    </dl>
  )
}
