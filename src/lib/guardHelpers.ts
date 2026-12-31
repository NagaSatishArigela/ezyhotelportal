import { activePropertyAllows } from './partner-session'
import { redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import type { Role } from '@/types'
import { currentPath } from './return-to'

/**
 * Call at the top of any protected route's beforeLoad.
 * Redirects to /login if unauthenticated or token expired.
 * Does NOT call logout() — avoids Zustand state mutation inside beforeLoad.
 */
export function requireAuth(role?: Role | Role[]) {
  const { isAuthenticated, user, token } = useAuthStore.getState()

  if (!isAuthenticated || !token || !user) {
    throw redirect({ to: '/login', search: { redirect: currentPath() } })
  }

  const allowed = role === undefined ? null : Array.isArray(role) ? role : [role]
  if (allowed && !allowed.includes(user.role)) {
    throw redirect({ to: '/login' })
  }
}

/** Owners and their desk managers share the /owner partner portal. */
export const PARTNER_ROLES: Role[] = ['owner', 'manager']

/**
 * Partner pages need an approved property. With `route`, the active
 * property's hotel permissions (develop) must also allow that page; without
 * them (older server, mocks) the role rules in the shell decide.
 */
export function requireApproved(route?: string) {
  const { user } = useAuthStore.getState()
  if (user?.onboardingStatus !== 'approved') {
    // Managers have no onboarding pages; the shell explains a property that isn't live.
    if (user?.role === 'manager') return
    throw redirect({ to: '/owner/status' })
  }
  if (route && !activePropertyAllows(route)) throw redirect({ to: '/owner/today' })
}

export function requireSuperAdmin() {
  const { isAuthenticated, user, token } = useAuthStore.getState()
  if (!isAuthenticated || !token || !user) {
    throw redirect({ to: '/login', search: { redirect: currentPath() } })
  }
  if (user.role !== 'super_admin') {
    throw redirect({ to: '/login' })
  }
}
