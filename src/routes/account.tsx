import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/lib/guardHelpers'
import { ensurePartnerProperties } from '@/lib/partner-session'
import { useAuthStore } from '@/store/auth.store'
import { RoleShell } from '@/components/shared/RoleShell'
import { AccountPage } from '@/pages/account/AccountPage'

export const Route = createFileRoute('/account')({
  beforeLoad: async () => {
    requireAuth()
    const role = useAuthStore.getState().user?.role
    // Hotel people see their profile inside the hotel portal, which needs their hotels.
    if (role === 'owner' || role === 'manager') await ensurePartnerProperties()
  },
  component: () => (
    <RoleShell>
      <AccountPage />
    </RoleShell>
  ),
})
