import { createFileRoute } from '@tanstack/react-router'
import { JoinTeamPage } from '@/pages/auth/JoinTeamPage'

// Public: managers and staff join a hotel team with the owner's invite code.
// Logged-in users can open it too (they only enter the code).
export const Route = createFileRoute('/join')({
  component: JoinTeamPage,
})
