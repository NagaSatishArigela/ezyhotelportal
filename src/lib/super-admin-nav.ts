import {
  AlertTriangle,
  BookOpen,
  Building2,
  ClipboardCheck,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Star,
  Ticket,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { DisputesUnresolvedBadge, VerificationQueueBadge } from '@/components/admin/AdminShell'
import { ReviewFlaggedBadge } from '@/pages/admin/AdminReviewsView'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  /** A live count of work waiting, hidden at zero. */
  Badge?: ComponentType
}

export interface NavGroup {
  label: string | null
  items: NavItem[]
}

/** Daily work first, then the directory, money and platform setup. */
export const SUPER_ADMIN_NAV: NavGroup[] = [
  { label: null, items: [{ href: '/super-admin/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    label: 'Operations',
    items: [
      { href: '/super-admin/verification', label: 'Property approvals', icon: ClipboardCheck, Badge: VerificationQueueBadge },
      { href: '/super-admin/bookings', label: 'All bookings', icon: BookOpen },
      { href: '/super-admin/disputes', label: 'Disputes', icon: AlertTriangle, Badge: DisputesUnresolvedBadge },
      { href: '/super-admin/reviews', label: 'Reviews', icon: Star, Badge: ReviewFlaggedBadge },
      { href: '/super-admin/tickets', label: 'Support tickets', icon: Ticket },
    ],
  },
  {
    label: 'Directory',
    items: [
      { href: '/super-admin/properties', label: 'Hotels', icon: Building2 },
      { href: '/super-admin/owners', label: 'Owners', icon: UserCheck },
      { href: '/super-admin/users', label: 'All users', icon: Users },
    ],
  },
  { label: 'Money', items: [{ href: '/super-admin/payouts', label: 'Payouts', icon: Wallet }] },
  {
    label: 'Platform',
    items: [
      { href: '/super-admin/admins', label: 'Admin team', icon: ShieldCheck },
      { href: '/super-admin/settings', label: 'Settings', icon: Settings },
    ],
  },
]

/**
 * Disputes live as a tab of All bookings, so only one of the two is lit:
 * Disputes while that tab is open, All bookings otherwise.
 */
export function isNavActive(href: string, pathname: string, tab: unknown): boolean {
  const onDisputesTab = pathname === '/super-admin/bookings' && tab === 'disputes'
  if (href === '/super-admin/disputes') return onDisputesTab || pathname.startsWith('/super-admin/disputes')
  if (href === '/super-admin/bookings' && onDisputesTab) return false
  return pathname === href || pathname.startsWith(href + '/')
}

/** The group and label of the page that's open, for the top bar. */
export function currentNavPage(pathname: string, tab: unknown): { group: string | null; label: string } | null {
  for (const g of SUPER_ADMIN_NAV) {
    const item = g.items.find((i) => isNavActive(i.href, pathname, tab))
    if (item) return { group: g.label, label: item.label }
  }
  return null
}
