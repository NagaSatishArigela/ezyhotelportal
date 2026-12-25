import { createFileRoute } from '@tanstack/react-router'
import { OwnerPropertiesPage } from '@/pages/owner/portal/OwnerPropertiesPage'

// Not approval-gated: owners with only drafts or properties in review land here too.
export const Route = createFileRoute('/owner/_portal/properties')({
  component: OwnerPropertiesPage,
})
