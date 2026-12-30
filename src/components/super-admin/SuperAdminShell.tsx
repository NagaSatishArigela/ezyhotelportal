import { useEffect, useState } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { LogOut, Menu, X } from 'lucide-react'
import { EzyMark, EzyWordmark } from '@/components/brand/EzyLogo'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { useUIStore } from '@/store/ui.store'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip'
import { SUPER_ADMIN_NAV, currentNavPage, isNavActive } from '@/lib/super-admin-nav'

function NavLinks({ collapsed, pathname, tab, onNavigate }: { collapsed: boolean; pathname: string; tab: unknown; onNavigate?: () => void }) {
  return (
    <>
      {SUPER_ADMIN_NAV.map((group, gi) => (
        <div key={group.label ?? 'top'} className={cn(gi > 0 && 'mt-4')}>
          {group.label &&
            (collapsed ? (
              <div className="mx-3 mb-2 border-t border-border" aria-hidden />
            ) : (
              <p className="px-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-navy-400">{group.label}</p>
            ))}
          {group.items.map(({ href, label, icon: Icon, Badge }) => {
            const active = isNavActive(href, pathname, tab)
            return (
              <Tooltip key={href}>
                <TooltipTrigger asChild>
                  <Link
                    to={href}
                    onClick={onNavigate}
                    className={cn(
                      'relative flex items-center gap-3 px-4 py-2 text-sm font-medium transition-colors',
                      collapsed && 'justify-center px-0',
                      active
                        ? 'bg-primary-50 text-primary-700 before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:rounded-r before:bg-primary-600'
                        : 'text-navy-600 hover:bg-navy-50 hover:text-navy-900',
                    )}
                    aria-current={active ? 'page' : undefined}
                    aria-label={label}
                  >
                    <Icon size={18} className={cn('shrink-0', active && 'text-primary-600')} aria-hidden />
                    {!collapsed && <span className="flex-1">{label}</span>}
                    {!collapsed && Badge && (
                      <span aria-hidden>
                        <Badge />
                      </span>
                    )}
                  </Link>
                </TooltipTrigger>
                {collapsed && <TooltipContent side="right">{label}</TooltipContent>}
              </Tooltip>
            )
          })}
        </div>
      ))}
    </>
  )
}

function Brand({ small }: { small: boolean }) {
  return small ? (
    <EzyMark size={26} aria-label="EzyHotels Super Admin" />
  ) : (
    <div className="flex items-center gap-2 select-none">
      <EzyMark size={28} className="shrink-0" />
      <span className="font-display font-bold leading-none">
        <EzyWordmark />
        <br />
        <span className="text-xs font-semibold uppercase tracking-widest text-primary-600">Super Admin</span>
      </span>
    </div>
  )
}

export function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const collapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggle = useUIStore((s) => s.toggleSidebar)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const tab = useRouterState({ select: (s) => (s.location.search as Record<string, unknown> | undefined)?.tab })
  const [drawerFor, setDrawerFor] = useState<string | null>(null)
  // The phone menu belongs to the page it was opened on, so a new page closes it.
  const drawer = drawerFor === pathname
  const page = currentNavPage(pathname, tab)

  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerFor(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawer])

  const initials =
    (user?.name ?? user?.phone ?? 'SA')
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'SA'

  const signOut = () => {
    logout()
    navigate({ to: '/login' })
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen bg-navy-50 font-body" data-testid="super-admin-shell">
        {/* Sidebar: wide screens */}
        <aside
          className={cn(
            'hidden flex-col border-r border-border bg-white transition-all duration-200 md:flex',
            collapsed ? 'w-16' : 'w-60',
          )}
        >
          <div className={cn('flex h-16 items-center border-b border-border px-4', collapsed && 'justify-center px-0')}>
            <Brand small={collapsed} />
          </div>
          <nav className="flex-1 overflow-y-auto py-3" aria-label="Super admin navigation">
            <NavLinks collapsed={collapsed} pathname={pathname} tab={tab} />
          </nav>
          <div className={cn('border-t border-border p-3', collapsed && 'flex flex-col items-center gap-2 p-2')}>
            {!collapsed && (
              <div className="mb-2 flex items-center gap-2">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary-100 text-xs font-bold text-primary-700">{initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-navy-900">{user?.name ?? user?.phone}</p>
                  <p className="truncate text-[11px] text-navy-400">{user?.email ?? 'Super admin'}</p>
                </div>
              </div>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={signOut}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-navy-500 transition-colors hover:bg-navy-50 hover:text-error-600',
                    collapsed && 'justify-center',
                  )}
                  aria-label="Sign out"
                  data-testid="super-admin-logout-btn"
                >
                  <LogOut size={15} aria-hidden />
                  {!collapsed && <span>Sign out</span>}
                </button>
              </TooltipTrigger>
              {collapsed && <TooltipContent side="right">Sign out</TooltipContent>}
            </Tooltip>
          </div>
        </aside>

        {/* Menu: phones */}
        {drawer && (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-navy-900/40" onClick={() => setDrawerFor(null)} />
            <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-4">
              <div className="flex h-16 items-center justify-between border-b border-border px-4">
                <Brand small={false} />
                <button type="button" onClick={() => setDrawerFor(null)} className="rounded-md p-1.5 text-navy-500 hover:bg-navy-50" aria-label="Close menu">
                  <X size={18} aria-hidden />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-3" aria-label="Super admin menu">
                <NavLinks collapsed={false} pathname={pathname} tab={tab} onNavigate={() => setDrawerFor(null)} />
              </nav>
              <div className="border-t border-border p-3">
                <button
                  onClick={signOut}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-navy-600 hover:bg-navy-50 hover:text-error-600"
                >
                  <LogOut size={15} aria-hidden /> Sign out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-white px-4 md:px-6">
            <button
              onClick={toggle}
              className="hidden rounded-md p-1.5 text-navy-500 transition-colors hover:bg-navy-50 hover:text-navy-900 md:block"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              data-testid="sidebar-toggle"
            >
              <Menu size={18} aria-hidden />
            </button>
            <button
              onClick={() => setDrawerFor(pathname)}
              className="rounded-md p-1.5 text-navy-500 hover:bg-navy-50 hover:text-navy-900 md:hidden"
              aria-label="Open menu"
              data-testid="super-admin-menu-btn"
            >
              <Menu size={20} aria-hidden />
            </button>
            {page && (
              <p className="min-w-0 truncate text-sm text-navy-500" data-testid="super-admin-breadcrumb">
                {page.group && <span>{page.group} / </span>}
                <span className="font-semibold text-navy-900">{page.label}</span>
              </p>
            )}
            <div className="ml-auto flex items-center gap-3">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary-100 text-sm font-bold text-primary-700">{initials}</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium text-navy-700 sm:block">{user?.name ?? user?.phone}</span>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  )
}
