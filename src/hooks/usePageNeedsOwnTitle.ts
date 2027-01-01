import { useAuth } from '@/hooks/useAuth'

const STAFF_ROLES = new Set(['super_admin', 'admin', 'support'])

/** Staff shells (super admin, admin, support) leave the page title to the page; the hotel shell shows it in its header. */
export function usePageNeedsOwnTitle(): boolean {
  const role = useAuth().role
  return role ? STAFF_ROLES.has(role) : false
}
