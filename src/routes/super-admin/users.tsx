import { createFileRoute } from '@tanstack/react-router'
import { SuperAdminUsersPage } from '@/pages/super-admin/SuperAdminUsersPage'
export const Route = createFileRoute('/super-admin/users')({
  component: SuperAdminUsersPage,
})
