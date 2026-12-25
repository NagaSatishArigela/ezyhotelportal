import type { OnboardingStatus } from '@/types'

export type ServerPropertyStatus =
  | 'draft' | 'pending_review' | 'needs_revision' | 'approved' | 'rejected' | 'suspended' | 'escalated' | null

/** Server property status → the portal's onboarding status. */
export function mapPropertyStatus(status: ServerPropertyStatus | string): OnboardingStatus {
  switch (status) {
    case null:              return 'not_started'
    case 'draft':           return 'in_progress'
    case 'pending_review':  return 'submitted'
    case 'needs_revision':  return 'revision_requested'
    case 'approved':        return 'approved'
    case 'rejected':        return 'rejected'
    case 'escalated':       return 'under_review'
    case 'suspended':       return 'suspended'
    default:                return 'in_progress'
  }
}

/** Short label for a property status in the switcher. */
export function propertyStatusLabel(status: string): string {
  switch (status) {
    case 'approved':       return 'Live'
    case 'pending_review':
    case 'escalated':      return 'In review'
    case 'needs_revision': return 'Changes requested'
    case 'rejected':       return 'Not approved'
    case 'suspended':      return 'Suspended'
    default:               return 'Setup'
  }
}
