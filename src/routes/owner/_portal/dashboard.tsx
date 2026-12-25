import { createFileRoute, redirect } from '@tanstack/react-router'

/** The old owner dashboard is now the Today desk board; keep the URL working. */
export const Route = createFileRoute('/owner/_portal/dashboard')({
  beforeLoad: () => {
    throw redirect({ to: '/owner/today', replace: true })
  },
})
