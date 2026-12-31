import { ChevronDown, LogOut, UserRound } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useAuth } from '@/hooks/useAuth'
import { useSignOut } from '@/hooks/useSignOut'
import { cn } from '@/lib/utils'
import { accountInitials } from '@/lib/account-labels'
import type { Role } from '@/types'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const ROLE_LABEL: Record<Role, string> = {
  super_admin: 'Super admin',
  admin: 'Admin',
  support: 'Support',
  owner: 'Hotel owner',
  applicant: 'Hotel owner',
  manager: 'Manager',
  hotel_admin: 'Manager',
  staff: 'Front desk',
}

interface AccountMenuProps {
  /** Overrides the plain role name, e.g. "Owner · all access". */
  roleLine?: string
  /** The hotel the person is working in, when there is one. */
  context?: string
  /** Show the name beside the avatar on wide screens. */
  showName?: boolean
  className?: string
}

/**
 * The account menu every role uses, always top right: who you are, your
 * profile and sign out. Keep it the only place that signs people out.
 */
export function AccountMenu({ roleLine, context, showName = true, className }: AccountMenuProps) {
  const { user } = useAuth()
  const signOut = useSignOut()
  if (!user) return null
  const role = roleLine || ROLE_LABEL[user.role] || ''
  const initials = user.avatarInitials || accountInitials(user.name, 'EH')
  const contact = user.email || user.phone

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${user.name || contact}`}
          data-testid="account-menu-trigger"
          className={cn(
            'inline-flex h-10 shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
            className,
          )}
        >
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarFallback className="bg-primary-100 text-xs font-bold text-primary-700">{initials}</AvatarFallback>
          </Avatar>
          {showName && (
            <span className="hidden min-w-0 flex-col leading-tight lg:flex">
              <span className="max-w-[160px] truncate text-sm font-semibold text-navy-900">{user.name || contact}</span>
              {role && <span className="max-w-[160px] truncate text-xs text-navy-500">{role}</span>}
            </span>
          )}
          <ChevronDown size={14} className="text-navy-500" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64" data-testid="account-menu">
        <DropdownMenuLabel className="px-3 py-2 font-normal normal-case tracking-normal">
          <p className="truncate text-sm font-semibold text-navy-900">{user.name || contact}</p>
          {contact && user.name && <p className="truncate text-xs text-navy-500">{contact}</p>}
          {(role || context) && (
            <p className="mt-1 truncate text-xs text-navy-500">{[role, context].filter(Boolean).join(' · ')}</p>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="gap-2 py-2">
          <Link to="/account" data-testid="account-profile-link">
            <UserRound size={15} aria-hidden /> My profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut} data-testid="account-sign-out" className="gap-2 py-2">
          <LogOut size={15} aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
