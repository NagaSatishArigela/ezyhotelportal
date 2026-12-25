import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { requireAuth } from '@/lib/guardHelpers'
import { canUseOwnerPages } from '@/lib/partner-session'
import { WizardShell } from '@/components/owner/WizardShell'

export const Route = createFileRoute('/owner/onboarding')({
  beforeLoad: () => {
    requireAuth('owner')
    // Setup (with its KYC documents) is the owner's: an owner working a property
    // as its manager is sent to the desk.
    if (!canUseOwnerPages()) throw redirect({ to: '/owner/today' })
  },
  component: () => (
    <WizardShell>
      <Outlet />
    </WizardShell>
  ),
})
