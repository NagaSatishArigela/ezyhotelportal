import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { BookingsPage } from '@/pages/desk/BookingsPage'

export const Route = createFileRoute('/owner/_portal/bookings/')({
  beforeLoad: () => requireApproved(),
  component: BookingsPage,
})
