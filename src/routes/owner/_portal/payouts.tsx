import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { OwnerPayoutsPage } from '@/pages/owner/portal/OwnerPayoutsView'

export const Route = createFileRoute('/owner/_portal/payouts')({
  beforeLoad: () => requireApproved('/owner/payouts'),
  component: OwnerPayoutsPage,
})
