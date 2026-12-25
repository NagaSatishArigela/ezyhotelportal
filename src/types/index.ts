/**
 * Portal roles. The partner shell works with 'owner' and 'manager' (from the
 * active property's role); 'applicant', 'hotel_admin' and 'staff' are
 * develop's hotel-access roles, still used by its pages.
 */
export type Role =
  | 'owner' | 'manager' | 'admin' | 'support' | 'super_admin'
  | 'applicant' | 'hotel_admin' | 'staff'

/** A user's role on one property (server enum PropertyRole). STAFF and HOTEL_ADMIN work like MANAGER at the desk. */
export type PropertyRole = 'OWNER' | 'HOTEL_ADMIN' | 'MANAGER' | 'STAFF'

/**
 * One property the signed-in partner user can work on (GET /me/properties).
 * The server also sends develop's hotel-access fields; `permissions` (empty
 * until the property is approved) is what the user may do there.
 */
export type PartnerProperty = {
  id: string
  name: string
  city: string | null
  status: string
  role: PropertyRole
  submissionRef: string | null
  propertyId?: string
  isActive?: boolean
  isApplicant?: boolean
  roleName?: string | null
  permissions?: string[]
}

export type OnboardingStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'under_review'
  | 'revision_requested'
  | 'approved'
  | 'rejected'
  | 'suspended'

export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: Role
  avatarInitials: string
  businessEntity?: 'individual' | 'sole_prop' | 'pvt_ltd' | 'partnership' | 'llp'
  onboardingStatus?: OnboardingStatus
  onboardingStep?: number // 1-7, which onboarding step they're on
  permissions?: string[]
  memberships?: HotelMembership[]
  propertyId?: string
}

export interface AuthTokenPayload {
  sub: string
  role: Role
  name: string
  email: string
  onboardingStatus: OnboardingStatus
  onboardingStep: number
  iat: number
  exp: number
}

export type Permission =
  // Owner
  | 'check_in_out'
  | 'manage_staff'
  | 'manage_disputes'
  | 'view_onboarding'
  | 'submit_onboarding'
  | 'view_approval_status'
  | 'update_media'
  | 'view_dashboard'
  | 'view_bookings'
  | 'manage_rooms'
  | 'view_analytics'
  | 'view_payouts'
  | 'manage_reviews'
  | 'view_availability'
  | 'manage_settings'
  // Admin
  | 'manage_verification_queue'
  | 'approve_property'
  | 'reject_property'
  | 'request_revision'
  | 'manage_all_users'
  | 'view_all_bookings'
  | 'process_payouts'
  | 'moderate_reviews'
  | 'resolve_disputes'
  | 'view_platform_analytics'
  | 'manage_properties_directory'
  // Support
  | 'view_support_tickets'
  | 'resolve_tickets'
  | 'lookup_users'
  | 'escalate_to_admin'

export interface HotelMembership {
  propertyId: string
  name: string
  status: string
  isActive: boolean
  isApplicant: boolean
  role: 'OWNER' | 'HOTEL_ADMIN' | 'MANAGER' | 'STAFF' | null
  roleName: string | null
  permissions: string[]
}
