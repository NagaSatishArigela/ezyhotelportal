import { api } from '../api'
import type { PartnerProperty, PropertyRole } from '@/types'

/**
 * One row of GET /me/properties. The server sends the M11 fields (id, city,
 * role, submissionRef) and develop's hotel-access fields (propertyId,
 * isApplicant, roleName, permissions); older servers send one set only.
 */
interface MyPropertyRow {
  id?: string
  propertyId?: string
  name: string | null
  city?: string | null
  status: string
  role: PropertyRole | null
  submissionRef?: string | null
  isActive?: boolean
  isApplicant?: boolean
  roleName?: string | null
  permissions?: string[]
}

const KNOWN_ROLES: PropertyRole[] = ['OWNER', 'HOTEL_ADMIN', 'MANAGER', 'STAFF']

function toPartnerProperty(row: MyPropertyRow): PartnerProperty {
  const id = row.id ?? row.propertyId ?? ''
  // The applicant owns their application even before approval (role null there).
  const role: PropertyRole = row.role && KNOWN_ROLES.includes(row.role) ? row.role : row.isApplicant ? 'OWNER' : 'STAFF'
  return {
    id,
    propertyId: id,
    name: row.name ?? 'Untitled property',
    city: row.city ?? null,
    status: row.status,
    role,
    submissionRef: row.submissionRef ?? null,
    isActive: row.isActive,
    isApplicant: row.isApplicant,
    roleName: row.roleName ?? null,
    permissions: row.permissions,
  }
}

/** GET /me/properties — every property the signed-in user has a role on. */
export async function fetchMyProperties(accessToken?: string): Promise<PartnerProperty[]> {
  const { data } = await api.get<MyPropertyRow[]>('/me/properties', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  })
  return Array.isArray(data) ? data.map(toPartnerProperty) : []
}
