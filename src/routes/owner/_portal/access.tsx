import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import { partnerLandingPath } from '@/lib/partner-session'

/** develop's hotel picker; the partner shell's property switcher replaces it. */
export const Route = createFileRoute('/owner/_portal/access')({
  beforeLoad: () => {
    const user = useAuthStore.getState().user
    throw redirect({ to: user ? partnerLandingPath(user) : '/login', replace: true })
  },
})
