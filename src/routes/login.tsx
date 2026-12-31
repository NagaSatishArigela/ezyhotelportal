import { createFileRoute, redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import { LoginPage } from '@/pages/auth/LoginPage'
import { parseLoginReason, safeReturnTo, type LoginReason } from '@/lib/return-to'

type LoginSearch = { intent?: 'list-property'; reason?: LoginReason; redirect?: string }

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    intent: search.intent === 'list-property' ? 'list-property' : undefined,
    reason: parseLoginReason(search.reason),
    redirect: safeReturnTo(search.redirect),
  }),
  beforeLoad: ({ search }) => {
    if (useAuthStore.getState().isAuthenticated) {
      throw redirect({ to: search.intent === 'list-property' ? '/list-property' : '/' })
    }
  },
  component: LoginRoute,
})

function LoginRoute() {
  const { intent, reason, redirect: returnTo } = Route.useSearch()
  return <LoginPage listingProperty={intent === 'list-property'} reason={reason} returnTo={returnTo} />
}
