import { createFileRoute } from '@tanstack/react-router'
import { SuperAdminOwnersPage } from '@/pages/super-admin/SuperAdminOwnersPage'
export const Route = createFileRoute('/super-admin/owners')({
  component: SuperAdminOwnersPage,
})
