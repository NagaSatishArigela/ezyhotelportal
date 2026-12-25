import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { HandoverPage } from '@/pages/desk/HandoverPage'

export const Route = createFileRoute('/owner/_portal/handover')({
  beforeLoad: () => requireApproved(),
  component: HandoverPage,
})
