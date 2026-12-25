import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { OwnerReviewsPage } from '@/pages/owner/portal/OwnerReviewsView'

export const Route = createFileRoute('/owner/_portal/reviews')({
  beforeLoad: () => requireApproved('/owner/reviews'),
  component: OwnerReviewsPage,
})
