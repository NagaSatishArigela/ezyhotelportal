import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { DayClosePage } from '@/pages/desk/DayClosePage'

export const Route = createFileRoute('/owner/_portal/day-close')({
  beforeLoad: () => requireApproved(),
  component: DayClosePage,
})
