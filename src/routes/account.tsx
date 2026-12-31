import { createFileRoute } from '@tanstack/react-router'
import { requireAuth } from '@/lib/guardHelpers'
import { RoleShell } from '@/components/shared/RoleShell'
import { AccountPage } from '@/pages/account/AccountPage'

export const Route = createFileRoute('/account')({
  beforeLoad: () => requireAuth(),
  component: () => (
    <RoleShell>
      <AccountPage />
    </RoleShell>
  ),
})
