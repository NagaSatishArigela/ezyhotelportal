import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { TodayPage } from '@/pages/desk/TodayPage'

export const Route = createFileRoute('/owner/_portal/today')({
  beforeLoad: () => requireApproved(),
  component: TodayPage,
})
