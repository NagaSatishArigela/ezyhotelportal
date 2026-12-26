import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, ChevronsUpDown, LogOut, Menu, QrCode, Search, UserPlus } from 'lucide-react'
import { EzyMark } from '@/components/brand/EzyLogo'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DeskActionsProvider } from '@/components/desk/DeskActions'
import { useDeskActions } from '@/components/desk/desk-actions-context'
import { StatusPill } from '@/components/desk/DeskUi'
import { useActiveProperty } from '@/hooks/useActiveProperty'
import { useAuth } from '@/hooks/useAuth'
import { useNow } from '@/hooks/useNow'
import { deskApi, deskKeys } from '@/lib/api/desk'
import { roomTypeLabel } from '@/lib/desk/labels'
import { formatISTClock, formatISTTimeSmart } from '@/lib/ist'
import { landingForStatus, syncAuthToProperty } from '@/lib/partner-session'
import { mapPropertyStatus, propertyStatusLabel } from '@/lib/property-status'
import { usePropertyStore } from '@/store/property.store'
import { cn } from '@/lib/utils'
import type { PartnerProperty } from '@/types'
import { buildNavGroups, isActivePath, pageTitle, type NavGroup } from './nav'
import { NotificationBell } from './NotificationBell'

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || 'P'
}

// ── Nav ─────────────────────────────────────────────────────────────────────

function NavList({ groups, pathname, compact, onNavigate }: { groups: NavGroup[]; pathname: string; compact?: boolean; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <span className={cn('px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-navy-500', compact && 'hidden xl:block')}>
            {g.title}
          </span>
          {g.items.map(({ href, label, icon: Icon, badge, locked }) => {
            const active = isActivePath(pathname, href)
            const inner = (
              <>
                <Icon size={18} aria-hidden className="shrink-0" />
                <span className={cn('flex-1 truncate', compact && 'hidden xl:inline')}>{label}</span>
                {locked ? (
                  <span className={cn('rounded-full bg-navy-100 px-2 py-px text-[11px] font-bold text-navy-600', compact && 'hidden xl:inline')}>Locked</span>
                ) : badge ? (
                  <span
                    className={cn(
                      'rounded-full bg-error-700 px-2 py-px text-xs font-bold text-white',
                      compact && 'absolute right-1 top-1 px-1.5 text-[10px] xl:static xl:px-2 xl:text-xs',
                    )}
                    aria-label={`${badge} need attention`}
                  >
                    {badge}
                  </span>
                ) : null}
              </>
            )
            const cls = cn(
              'relative flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors',
              compact && 'justify-center xl:justify-start',
              active ? 'bg-primary-50 font-semibold text-primary-800' : 'text-navy-700 hover:bg-navy-50 hover:text-navy-900',
            )
            if (locked) {
              return (
                <button
                  key={href}
                  type="button"
                  title={label}
                  className={cn(cls, 'text-navy-500')}
                  onClick={() => toast(`${label} opens after EzyHotels approves this property`)}
                >
                  {inner}
                </button>
              )
            }
            return (
              <Link key={href} to={href} title={label} aria-current={active ? 'page' : undefined} className={cls} onClick={onNavigate}>
                {inner}
              </Link>
            )
          })}
        </div>
      ))}
    </div>
  )
}

// ── Property switcher ───────────────────────────────────────────────────────

function PropertySwitcher({ compactLabel }: { compactLabel?: boolean }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { property, propertyId } = useActiveProperty()
  const properties = usePropertyStore((s) => s.properties)
  const setActive = usePropertyStore((s) => s.setActive)
  const isOwnerUser = user?.role === 'owner'
  // Owners see every property they own or run; managers only the ones they run.
  const list = isOwnerUser ? properties : properties.filter((p) => p.role !== 'OWNER')
  const name = property?.name ?? 'Your property'
  const line = property ? [property.city, propertyStatusLabel(property.status)].filter(Boolean).join(' · ') : ''

  const switchTo = (p: PartnerProperty) => {
    if (p.id === propertyId) return
    setActive(p.id)
    syncAuthToProperty(p)
    toast.success(`Switched to ${p.name}`)
    const s = mapPropertyStatus(p.status)
    if (s === 'approved' || user?.role === 'manager') navigate({ to: '/owner/today' })
    else navigate({ to: landingForStatus(s) })
  }

  const button = (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-navy-900 text-[13px] font-bold text-white">
        {initials(name)}
      </span>
      <span className={cn('flex min-w-0 flex-col text-left', compactLabel && 'hidden sm:flex')}>
        <span className="truncate text-sm font-bold text-navy-900">{name}</span>
        {line && <span className="truncate text-xs text-navy-600">{line}</span>}
      </span>
    </span>
  )

  if (list.length <= 1 && !isOwnerUser) {
    return <div className="flex min-h-11 items-center rounded-[12px] border border-border bg-navy-50 px-2.5" aria-label={`Property: ${name}`}>{button}</div>
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Switch property. Current: ${name}`}
          className="flex min-h-11 max-w-[280px] items-center gap-2 rounded-[12px] border border-border bg-navy-50 px-2.5 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
        >
          {button}
          <ChevronsUpDown size={14} aria-hidden className="shrink-0 text-navy-500" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-navy-500">
          {isOwnerUser ? 'Switch property' : 'Your properties'}
        </DropdownMenuLabel>
        {list.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => switchTo(p)} className="flex items-center gap-2.5 py-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-navy-100 text-xs font-bold text-navy-800">
              {initials(p.name)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-navy-900">{p.name}</span>
              <span className="truncate text-xs text-navy-600">
                {[p.city, propertyStatusLabel(p.status), p.role !== 'OWNER' ? 'Manager' : null].filter(Boolean).join(' · ')}
              </span>
            </span>
            {p.id === propertyId && <Check size={16} aria-label="Current property" className="text-primary-700" />}
          </DropdownMenuItem>
        ))}
        {isOwnerUser && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate({ to: '/owner/properties' as never })} className="py-2 text-sm font-semibold text-primary-800">
              All properties →
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// ── Top bar pieces ──────────────────────────────────────────────────────────

function IstClock() {
  const now = useNow(15_000)
  return <span className="text-sm text-navy-700">{formatISTClock(now)}</span>
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function FindBooking({ propertyId }: { propertyId: string }) {
  const navigate = useNavigate()
  const now = useNow()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const term = useDebounced(q.trim(), 250)
  const show = open && q.trim().length >= 2

  const { data: hits = [], isFetching, isError } = useQuery({
    queryKey: deskKeys.search(propertyId, term),
    queryFn: () => deskApi.search(propertyId, term),
    enabled: term.length >= 2,
  })

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const clear = () => { setQ(''); setOpen(false) }

  return (
    <div ref={boxRef} className="relative w-full sm:w-[300px]" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}>
      <label className="flex min-h-11 items-center gap-2 rounded-[10px] border border-navy-200 bg-white px-2.5 focus-within:border-primary-600">
        <Search size={16} aria-hidden className="text-navy-600" />
        <span className="sr-only">Find a booking</span>
        <input
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder="Name, booking ref or phone"
          className="min-w-0 flex-1 border-0 bg-transparent text-sm text-navy-900 outline-none placeholder:text-navy-400"
        />
      </label>
      {show && (
        <div className="absolute left-0 top-[50px] z-30 w-[360px] max-w-[90vw] rounded-xl border border-border bg-white p-1.5 shadow-3" aria-label="Search results">
          {hits.map((b) => (
            <button
              key={b.id}
              type="button"
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[10px] px-2.5 text-left hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
              onClick={() => { clear(); navigate({ to: '/owner/bookings/$bookingId', params: { bookingId: b.id } }) }}
            >
              <span className="flex min-w-0 flex-col">
                <b className="truncate text-sm text-navy-900">{b.guestName ?? 'Guest'}</b>
                <span className="truncate text-xs text-navy-600">
                  {b.bookingRef} · {roomTypeLabel(b.roomType, b.roomTypeName)} · {formatISTTimeSmart(b.checkInAt, now)}
                </span>
              </span>
              <StatusPill booking={b} now={now} />
            </button>
          ))}
          {!isFetching && term.length >= 2 && hits.length === 0 && (
            <div className="p-3 text-sm text-navy-700">
              {isError ? 'Search is not available right now. Try again.' : 'No booking matches. Try the last 4 digits of the phone or the EZ- number.'}
            </div>
          )}
          {isFetching && hits.length === 0 && <div className="p-3 text-sm text-navy-600">Searching…</div>}
          <button type="button" onClick={clear} className="px-2 py-1.5 text-sm font-semibold text-primary-800 underline">
            Clear search
          </button>
        </div>
      )}
    </div>
  )
}

function DeskButtons() {
  const { openScan, openWalkIn } = useDeskActions()
  return (
    <>
      <button
        type="button"
        onClick={openScan}
        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
      >
        <QrCode size={16} aria-hidden /> Scan QR to check in
      </button>
      <button
        type="button"
        onClick={openWalkIn}
        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
      >
        <UserPlus size={16} aria-hidden /> Walk-in
      </button>
    </>
  )
}

// ── Shell ───────────────────────────────────────────────────────────────────

export function PartnerShell({ children }: { children: React.ReactNode }) {
  return (
    <DeskActionsProvider>
      <ShellFrame>{children}</ShellFrame>
    </DeskActionsProvider>
  )
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()
  const { propertyId, isOwner, isManager, isLive, role } = useActiveProperty()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [menuOpen, setMenuOpen] = useState(false)
  const isOwnerUser = user?.role === 'owner'
  const deskOn = !!propertyId && isLive

  const { data: today } = useQuery({
    queryKey: deskKeys.today(propertyId),
    queryFn: () => deskApi.today(propertyId as string),
    enabled: deskOn,
    refetchInterval: 60_000,
  })
  const { data: handover } = useQuery({
    queryKey: deskKeys.handover(propertyId),
    queryFn: () => deskApi.handover(propertyId as string),
    enabled: deskOn,
    refetchInterval: 120_000,
  })
  const latest = handover?.latest ?? today?.latestHandover ?? null
  const handoverBadge = latest && !latest.acknowledgedAt && latest.fromUserId !== user?.id ? 1 : 0

  const groups = buildNavGroups({
    isOwner,
    isLive,
    isOwnerUser,
    badges: { attention: today?.attention?.length ?? 0, handover: handoverBadge, formC: today?.formCDue ?? 0 },
  })

  const signOut = () => {
    logout()
    qc.clear()
    navigate({ to: '/login' })
  }

  const roleLine = isOwner ? 'Owner · all access' : role === 'STAFF' ? 'Front desk' : isManager ? 'Front-desk manager' : ''
  const managerNotLive = !isLive && !isOwnerUser

  const userBlock = (compact?: boolean) => (
    <div className="flex items-center gap-2.5 border-t border-border px-2 pt-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-[13px] font-bold text-primary-800">
        {user?.avatarInitials ?? initials(user?.name ?? '')}
      </span>
      <span className={cn('flex min-w-0 flex-1 flex-col', compact && 'hidden xl:flex')}>
        <span className="truncate text-sm font-semibold text-navy-900">{user?.name}</span>
        <span className="truncate text-xs text-navy-600">{roleLine}</span>
      </span>
      <button
        type="button"
        onClick={signOut}
        aria-label="Sign out"
        title="Sign out"
        className={cn('inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-navy-600 hover:bg-navy-50 hover:text-error-700', compact && 'hidden xl:inline-flex')}
      >
        <LogOut size={16} aria-hidden />
      </button>
    </div>
  )

  const brand = (compact?: boolean) => (
    <div className={cn('flex items-center gap-2.5 px-2', compact && 'justify-center xl:justify-start')}>
      <EzyMark size={22} className="shrink-0" />
      <span className={cn('font-display text-[17px] font-bold text-navy-900', compact && 'hidden xl:inline')}>EzyHotels</span>
      <span className={cn('ml-auto rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-800', compact && 'hidden xl:inline')}>
        Partner
      </span>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-navy-50 text-navy-900">
      <nav
        aria-label="Partner portal"
        className="desk-noprint sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-white px-2.5 py-4 md:flex xl:w-[240px] xl:px-3"
      >
        {brand(true)}
        <NavList groups={groups} pathname={pathname} compact />
        <div className="mt-auto">{userBlock(true)}</div>
      </nav>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent className="left-0 top-0 h-full max-h-screen w-[280px] max-w-[85vw] translate-x-0 translate-y-0 overflow-y-auto rounded-none p-4">
          <DialogTitle className="sr-only">Menu</DialogTitle>
          <DialogDescription className="sr-only">Partner portal navigation</DialogDescription>
          <div className="flex h-full flex-col gap-5">
            {brand()}
            <NavList groups={groups} pathname={pathname} onNavigate={() => setMenuOpen(false)} />
            <div className="mt-auto">{userBlock()}</div>
          </div>
        </DialogContent>
      </Dialog>

      <main className="min-w-0 flex-1 px-3 pb-12 pt-3 sm:px-6 sm:pt-4">
        <div className="desk-noprint mb-3 flex items-center gap-2 md:hidden">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-navy-200 bg-white"
          >
            <Menu size={18} aria-hidden />
          </button>
          <PropertySwitcher compactLabel />
        </div>

        <div className="mx-auto flex max-w-[1240px] flex-col gap-3.5">
          <header className="desk-noprint flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <div className="hidden md:block"><PropertySwitcher /></div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="font-display text-2xl font-bold text-navy-900">{pageTitle(pathname)}</h1>
                <IstClock />
              </div>
            </div>
            {deskOn && (
              <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                <FindBooking propertyId={propertyId as string} />
                <DeskButtons />
                {isOwner && <NotificationBell />}
              </div>
            )}
          </header>

          {managerNotLive ? (
            <section className="rounded-xl border border-border bg-white p-8 text-center">
              <h2 className="font-display text-lg font-semibold text-navy-900">This property is not live yet</h2>
              <p className="mt-1 text-sm text-navy-600">
                The desk opens once EzyHotels approves the property. Ask the owner if you think this is wrong.
              </p>
            </section>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  )
}
