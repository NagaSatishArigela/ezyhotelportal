import { createFileRoute, Outlet } from '@tanstack/react-router'
import { PARTNER_ROLES, requireAuth } from '@/lib/guardHelpers'

// This is the owner segment guard only — no shell here.
// Each child route renders its own shell (WizardShell for onboarding, PartnerShell for portal).
// Desk managers share this segment with owners; owner-only pages are guarded in _portal.
export const Route = createFileRoute('/owner')({
  beforeLoad: () => requireAuth(PARTNER_ROLES),
  component: () => <Outlet />,
})
