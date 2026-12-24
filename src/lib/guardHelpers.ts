import { redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import type { Role } from '@/types'

/**
 * Call at the top of any protected route's beforeLoad.
 * Redirects to /login if unauthenticated or token expired.
 * Does NOT call logout() — avoids Zustand state mutation inside beforeLoad.
 */
export function requireAuth(role?: Role | Role[]) {
  const { isAuthenticated, user, token } = useAuthStore.getState()

  if (!isAuthenticated || !token || !user) {
    throw redirect({ to: '/login' })
  }

  const allowed = role === undefined ? null : Array.isArray(role) ? role : [role]
  if (allowed && !allowed.includes(user.role)) {
    throw redirect({ to: '/login' })
  }
}

/** Owners and their desk managers share the /owner partner portal. */
export const PARTNER_ROLES: Role[] = ['owner', 'manager']

export function requireApproved() {
  const { user } = useAuthStore.getState()
  if (user?.onboardingStatus !== 'approved') {
    // Managers have no onboarding pages; the shell explains a property that isn't live.
    if (user?.role === 'manager') return
    throw redirect({ to: '/owner/status' })
  }
}

export function requireSuperAdmin() {
  const { isAuthenticated, user, token } = useAuthStore.getState()
  if (!isAuthenticated || !token || !user) {
    throw redirect({ to: '/login' })
  }
  if (user.role !== 'super_admin') {
    throw redirect({ to: '/login' })
  }
}
