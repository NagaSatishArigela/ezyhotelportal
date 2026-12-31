import { redirect } from '@tanstack/react-router'
import { useAuthStore } from '@/store/auth.store'
import { useOnboardingStore } from '@/store/onboarding.store'
import { pickDefaultProperty, usePropertyStore } from '@/store/property.store'
import { fetchMyProperties } from '@/lib/api/me'
import { mapPropertyStatus } from '@/lib/property-status'
import type { OnboardingStatus, PartnerProperty, Role, User } from '@/types'

/** Owner if the user owns any property (or has none yet: a new owner); manager if they only run desks. */
export function resolvePartnerRole(list: PartnerProperty[]): Extract<Role, 'owner' | 'manager'> {
  if (list.length === 0) return 'owner'
  return list.some((p) => p.role === 'OWNER' || p.isApplicant) ? 'owner' : 'manager'
}

/** Portal role: staff roles from the account, otherwise owner or manager from the property roles. */
export function portalRoleFor(globalRole: 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'SUPPORT', properties: PartnerProperty[]): Role {
  if (globalRole === 'SUPER_ADMIN') return 'super_admin'
  if (globalRole === 'ADMIN') return 'admin'
  if (globalRole === 'SUPPORT') return 'support'
  return resolvePartnerRole(properties)
}

/** The joined property first: from the list when it loaded, else as the accept call returned it. */
export function withJoined(list: PartnerProperty[], joined: PartnerProperty | null): PartnerProperty[] {
  if (!joined || list.some((p) => p.id === joined.id)) return list
  return [...list, joined]
}

/** The property to open after sign-in: the remembered one when still valid, else the first live one. */
export function pickActiveProperty(list: PartnerProperty[], preferredId: string | null): PartnerProperty | null {
  return list.find((p) => p.id === preferredId) ?? pickDefaultProperty(list)
}

export type PartnerLandingPath = '/owner/today' | '/owner/status' | '/owner/onboarding/step1'

/** Where an owner or manager lands, from the active property's status. */
export function partnerLandingPath(user: Pick<User, 'role' | 'onboardingStatus'>): PartnerLandingPath {
  if (user.role === 'manager') return '/owner/today'
  return landingForStatus(user.onboardingStatus ?? 'not_started')
}

export function landingForStatus(s: OnboardingStatus): PartnerLandingPath {
  if (s === 'approved') return '/owner/today'
  if (s === 'submitted' || s === 'under_review' || s === 'revision_requested' || s === 'rejected' || s === 'suspended') {
    return '/owner/status'
  }
  return '/owner/onboarding/step1'
}

/** Point the auth user (used by the onboarding wizard and older pages) at a property. */
export function syncAuthToProperty(p: PartnerProperty) {
  const onboardingStatus = mapPropertyStatus(p.status)
  useAuthStore.setState((s) => ({
    user: s.user ? { ...s.user, propertyId: p.id, onboardingStatus } : null,
  }))
  const user = useAuthStore.getState().user
  if (user?.role === 'owner' && p.role === 'OWNER') useOnboardingStore.getState().bindOwner(user.id, p.id)
}

/** Store the list, keep the active property valid and sync the auth user to it. */
export function applyPartnerProperties(list: PartnerProperty[]) {
  usePropertyStore.getState().setProperties(list)
  const { activePropertyId, properties } = usePropertyStore.getState()
  const active = properties.find((p) => p.id === activePropertyId)
  if (active) syncAuthToProperty(active)
}

/**
 * Route bootstrap: load /me/properties when the store is empty (first visit
 * after sign-in, or a store cleared by another tab). Never blocks the portal
 * when the endpoint is unavailable.
 */
export async function ensurePartnerProperties(): Promise<void> {
  const { user, token } = useAuthStore.getState()
  if (!user || !token || (user.role !== 'owner' && user.role !== 'manager')) return
  if (usePropertyStore.getState().properties.length > 0) return
  try {
    const list = await fetchMyProperties()
    if (list.length > 0) applyPartnerProperties(list)
  } catch {
    // Older server without /me/properties: fall back to user.propertyId.
  }
}

/** develop's page → hotel permission map (server PROPERTY_PERMISSIONS). */
export const HOTEL_ROUTE_PERMISSIONS: Record<string, string> = {
  bookings: 'view_bookings',
  availability: 'view_availability',
  rooms: 'manage_rooms',
  analytics: 'view_analytics',
  reviews: 'manage_reviews',
  disputes: 'manage_disputes',
  settings: 'manage_settings',
  team: 'manage_staff',
}

/**
 * True when the active property's permissions allow `route`. Pages without a
 * mapped permission, and properties without a permissions list (older
 * server, mocks), are left to the role rules.
 */
export function activePropertyAllows(route: string): boolean {
  const { properties, activePropertyId } = usePropertyStore.getState()
  const active = properties.find((p) => p.id === activePropertyId)
  const permissions = active?.permissions
  if (!permissions || permissions.length === 0) return true
  const page = route.split('/').filter(Boolean)[1] ?? ''
  const needed = HOTEL_ROUTE_PERMISSIONS[page]
  return !needed || permissions.includes(needed)
}

/** Paths only a property OWNER may open. Managers are sent to Today. */
export const OWNER_ONLY_PATHS = [
  '/owner/properties',
  '/owner/analytics',
  '/owner/payouts',
  '/owner/team',
  '/owner/settings',
  '/owner/notifications',
] as const

export function isOwnerOnlyPath(pathname: string): boolean {
  return OWNER_ONLY_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))
}

/** True when the signed-in user may use owner-only pages for the active property. */
export function canUseOwnerPages(pathname?: string): boolean {
  const { user } = useAuthStore.getState()
  if (!user || user.role !== 'owner') return false
  // An owner can always see their list of properties, even while working a
  // property where they are only a manager.
  if (pathname && (pathname === '/owner/properties' || pathname.startsWith('/owner/properties/'))) return true
  const { properties, activePropertyId } = usePropertyStore.getState()
  const active = properties.find((p) => p.id === activePropertyId)
  return active ? active.role === 'OWNER' : true
}

/** beforeLoad guard for the partner portal layout. */
/** Pages front desk staff don't use: prices, reviews and disputes. */
export const NOT_FOR_STAFF_PATHS = ['/owner/rooms', '/owner/reviews', '/owner/disputes'] as const

function activeRoleIsStaff(): boolean {
  const { properties, activePropertyId } = usePropertyStore.getState()
  return properties.find((p) => p.id === activePropertyId)?.role === 'STAFF'
}

export function guardPartnerPath(pathname: string) {
  if (isOwnerOnlyPath(pathname) && !canUseOwnerPages(pathname)) {
    throw redirect({ to: '/owner/today' })
  }
  if (activeRoleIsStaff() && NOT_FOR_STAFF_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    throw redirect({ to: '/owner/today' })
  }
}
