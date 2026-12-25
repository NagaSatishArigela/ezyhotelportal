import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { AvailabilityPage } from '@/pages/desk/AvailabilityPage'

export const Route = createFileRoute('/owner/_portal/availability')({
  beforeLoad: () => requireApproved('/owner/availability'),
  component: AvailabilityPage,
})
