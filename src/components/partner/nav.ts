import {
  CalendarDays, BookOpen, CalendarClock, ArrowLeftRight, Lock, ListChecks, BedDouble, Star, Gavel,
  Building2, BarChart2, Wallet, Users, Settings, ClipboardList, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  badge?: number
  locked?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export interface NavBadges {
  attention: number
  handover: number
  formC: number
}

/**
 * Nav groups as the prototype's navGroups. Business is for owners only, and
 * front desk staff only see the desk and shift pages (no prices, reviews or
 * disputes). `allows` drops pages the hotel's own permissions don't give.
 */
export function buildNavGroups(opts: {
  isOwner: boolean
  isLive: boolean
  isOwnerUser: boolean
  isStaff?: boolean
  badges: NavBadges
  allows?: (href: string) => boolean
}): NavGroup[] {
  const { isOwner, isLive, isOwnerUser, isStaff = false, badges, allows } = opts
  const permitted = (list: NavGroup[]) =>
    allows
      ? list.map((g) => ({ ...g, items: g.items.filter((i) => i.locked || allows(i.href)) })).filter((g) => g.items.length > 0)
      : list
  if (!isLive) {
    const lock = (href: string, label: string, icon: LucideIcon): NavItem => ({ href, label, icon, locked: true })
    return [
      ...(isOwnerUser ? [{ title: 'Setup', items: [{ href: '/owner/status', label: 'Property setup', icon: ClipboardList }] }] : []),
      {
        title: 'After approval',
        items: [
          lock('/owner/today', 'Today', CalendarDays),
          lock('/owner/bookings', 'Bookings', BookOpen),
          lock('/owner/availability', 'Availability', CalendarClock),
          lock('/owner/rooms', 'Rooms & pricing', BedDouble),
          lock('/owner/reviews', 'Reviews', Star),
        ],
      },
      ...(isOwnerUser ? [{ title: 'Business', items: [{ href: '/owner/properties', label: 'All properties', icon: Building2 }] }] : []),
    ]
  }
  const groups: NavGroup[] = [
    {
      title: 'Front desk',
      items: [
        { href: '/owner/today', label: 'Today', icon: CalendarDays, badge: badges.attention },
        { href: '/owner/bookings', label: 'Bookings', icon: BookOpen },
        { href: '/owner/availability', label: 'Availability', icon: CalendarClock },
      ],
    },
    {
      title: 'Shift',
      items: [
        { href: '/owner/handover', label: 'Shift handover', icon: ArrowLeftRight, badge: badges.handover },
        { href: '/owner/day-close', label: 'Day close', icon: Lock },
        { href: '/owner/register', label: 'Guest register', icon: ListChecks, badge: badges.formC },
      ],
    },
    ...(isStaff
      ? []
      : [{
          title: 'Property',
          items: [
            { href: '/owner/rooms', label: 'Rooms & pricing', icon: BedDouble },
            { href: '/owner/reviews', label: 'Reviews', icon: Star },
            { href: '/owner/disputes', label: 'Disputes', icon: Gavel },
          ],
        }]),
  ]
  if (isOwner) {
    groups.push({
      title: 'Business',
      items: [
        { href: '/owner/properties', label: 'All properties', icon: Building2 },
        { href: '/owner/analytics', label: 'Analytics', icon: BarChart2 },
        { href: '/owner/payouts', label: 'Payouts', icon: Wallet },
        { href: '/owner/team', label: 'Team', icon: Users },
        { href: '/owner/settings', label: 'Settings', icon: Settings },
      ],
    })
  } else if (isOwnerUser) {
    groups.push({ title: 'Business', items: [{ href: '/owner/properties', label: 'All properties', icon: Building2 }] })
  }
  return permitted(groups)
}

/** Pages where the front desk works, so the desk search and buttons belong on them. */
export const DESK_PATHS = ['/owner/today', '/owner/bookings', '/owner/availability', '/owner/handover', '/owner/day-close', '/owner/register'] as const

export function isDeskPath(pathname: string): boolean {
  return DESK_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

const TITLES: [string, string][] = [
  ['/owner/today', 'Today'],
  ['/owner/bookings/', 'Booking'],
  ['/owner/bookings', 'Bookings'],
  ['/owner/availability', 'Availability'],
  ['/owner/handover', 'Shift handover'],
  ['/owner/day-close', 'Day close'],
  ['/owner/register', 'Guest register'],
  ['/owner/rooms', 'Rooms & pricing'],
  ['/owner/reviews', 'Reviews'],
  ['/owner/disputes', 'Disputes'],
  ['/owner/properties', 'All properties'],
  ['/owner/analytics', 'Analytics'],
  ['/owner/payouts', 'Payouts'],
  ['/owner/team', 'Team'],
  ['/owner/settings', 'Settings'],
  ['/owner/notifications', 'Notifications'],
  ['/owner/status', 'Property setup'],
  ['/account', 'My profile'],
]

export function pageTitle(pathname: string): string {
  return TITLES.find(([p]) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : p + '/'))?.[1] ?? 'Partner portal'
}

export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/')
}
