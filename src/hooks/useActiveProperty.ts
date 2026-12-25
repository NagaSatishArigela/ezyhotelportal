import { useShallow } from 'zustand/react/shallow'
import { usePropertyStore } from '@/store/property.store'
import { useAuthStore } from '@/store/auth.store'
import type { PartnerProperty, PropertyRole } from '@/types'

export interface ActiveProperty {
  propertyId: string | null
  property: PartnerProperty | null
  role: PropertyRole | null
  isOwner: boolean
  isManager: boolean
  isLive: boolean
}

/**
 * The property the partner is working on now. Falls back to the single
 * property on the auth user when /me/properties was not available (older
 * servers), so the portal keeps working for one-property owners.
 */
export function useActiveProperty(): ActiveProperty {
  const { properties, activePropertyId } = usePropertyStore(
    useShallow((s) => ({ properties: s.properties, activePropertyId: s.activePropertyId })),
  )
  const user = useAuthStore((s) => s.user)
  return resolveActiveProperty(properties, activePropertyId, user)
}

export function resolveActiveProperty(
  properties: PartnerProperty[],
  activePropertyId: string | null,
  user: { role: string; propertyId?: string; onboardingStatus?: string } | null,
): ActiveProperty {
  const property = properties.find((p) => p.id === activePropertyId) ?? null
  if (property) {
    const role = property.role
    return {
      propertyId: property.id,
      property,
      role,
      isOwner: role === 'OWNER',
      isManager: role === 'MANAGER' || role === 'STAFF',
      isLive: property.status === 'approved',
    }
  }
  if (user?.propertyId && (user.role === 'owner' || user.role === 'manager')) {
    const role: PropertyRole = user.role === 'owner' ? 'OWNER' : 'MANAGER'
    return {
      propertyId: user.propertyId,
      property: null,
      role,
      isOwner: role === 'OWNER',
      isManager: role === 'MANAGER',
      isLive: user.onboardingStatus === 'approved',
    }
  }
  return { propertyId: null, property: null, role: null, isOwner: false, isManager: false, isLive: false }
}
