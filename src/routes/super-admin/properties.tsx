import { createFileRoute } from '@tanstack/react-router'
import { SuperAdminHotelsPage } from '@/pages/super-admin/SuperAdminHotelsPage'
export const Route = createFileRoute('/super-admin/properties')({
  component: SuperAdminHotelsPage,
})
