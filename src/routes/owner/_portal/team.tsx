import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { OwnerTeamPage } from '@/pages/owner/portal/OwnerTeamPage'

export const Route = createFileRoute('/owner/_portal/team')({
  beforeLoad: () => requireApproved('/owner/team'),
  component: OwnerTeamPage,
})
