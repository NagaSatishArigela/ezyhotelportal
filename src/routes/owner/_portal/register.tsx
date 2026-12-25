import { createFileRoute } from '@tanstack/react-router'
import { requireApproved } from '@/lib/guardHelpers'
import { GuestRegisterPage } from '@/pages/desk/GuestRegisterPage'

export const Route = createFileRoute('/owner/_portal/register')({
  beforeLoad: () => requireApproved(),
  component: GuestRegisterPage,
})
