import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ownerNotificationsApi } from '@/lib/api/ownerNotifications'
import { cn } from '@/lib/utils'

/** Owner notification bell (same behaviour and test ids as the old OwnerShell bell). */
export function NotificationBell() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data: countData } = useQuery({
    queryKey: ['owner-notifications-count'],
    queryFn: ownerNotificationsApi.unreadCount,
    refetchInterval: 60_000,
  })
  const { data: recentData } = useQuery({
    queryKey: ['owner-notifications-bell'],
    queryFn: () => ownerNotificationsApi.list(1, 10),
    refetchInterval: 60_000,
  })
  const markRead = useMutation({
    mutationFn: (id: string) => ownerNotificationsApi.markRead(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-notifications'] })
      qc.invalidateQueries({ queryKey: ['owner-notifications-count'] })
      qc.invalidateQueries({ queryKey: ['owner-notifications-bell'] })
    },
  })
  const unread = countData?.count ?? 0

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-navy-600 hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          aria-label={unread > 0 ? `Notifications — ${unread} unread` : 'Notifications'}
          data-testid="bell-btn"
        >
          <Bell size={19} aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              data-testid="bell-badge"
              className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error-700 px-1 text-[9px] font-bold text-white"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-navy-900">Notifications</p>
          {unread > 0 && <span className="text-xs text-navy-600">{unread} unread</span>}
        </div>
        <div className="max-h-80 overflow-y-auto" data-testid="bell-dropdown">
          {!recentData || recentData.items.length === 0 ? (
            <div className="py-8 text-center text-sm text-navy-500">No notifications yet</div>
          ) : (
            recentData.items.map((n) => (
              <button
                key={n.id}
                type="button"
                data-testid="bell-notification-item"
                className={cn(
                  'flex w-full gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-0 hover:bg-navy-50',
                  !n.isRead && 'bg-primary-50/40',
                )}
                onClick={() => {
                  if (!n.isRead) markRead.mutate(n.id)
                  if (n.actionUrl) navigate({ to: n.actionUrl as never })
                }}
              >
                <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', !n.isRead && 'bg-primary-600')} aria-hidden />
                <span className="min-w-0">
                  <span className={cn('block text-sm text-navy-900', !n.isRead && 'font-semibold')}>{n.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-navy-600">{n.body}</span>
                </span>
              </button>
            ))
          )}
        </div>
        <div className="border-t border-border px-4 py-2.5">
          <Link to="/owner/notifications" className="text-xs font-medium text-primary-700 hover:underline">
            View all notifications →
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
