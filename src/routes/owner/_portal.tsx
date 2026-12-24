import { createFileRoute, Outlet } from '@tanstack/react-router'
import { PARTNER_ROLES, requireAuth } from '@/lib/guardHelpers'
import { ensurePartnerProperties, guardPartnerPath } from '@/lib/partner-session'
import { PartnerShell } from '@/components/partner/PartnerShell'

export const Route = createFileRoute('/owner/_portal')({
  beforeLoad: async ({ location }) => {
    requireAuth(PARTNER_ROLES)
    await ensurePartnerProperties()
    guardPartnerPath(location.pathname)
  },
  component: () => (
    <PartnerShell>
      <Outlet />
    </PartnerShell>
  ),
})
