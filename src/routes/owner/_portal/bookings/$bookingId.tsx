import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { BookingDetailPage } from '@/pages/desk/BookingDetailPage'

export const Route = createFileRoute('/owner/_portal/bookings/$bookingId')({
  beforeLoad: () => requireApproved(),
  component: BookingDetailRoute,
})

function BookingDetailRoute() {
  const { bookingId } = Route.useParams()
  return <BookingDetailPage bookingId={bookingId} />
}
