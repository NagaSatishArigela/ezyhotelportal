import { useAuth } from '@/hooks/useAuth'

/** Only the super admin shell leaves the page title to the page; the others show it in their header. */
export function usePageNeedsOwnTitle(): boolean {
  return useAuth().role === 'super_admin'
}
