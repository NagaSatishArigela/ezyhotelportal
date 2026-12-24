import { api } from '../api'
import type { PartnerProperty, PropertyRole } from '@/types'

interface MyPropertyRow {
  id: string
  name: string | null
  city: string | null
  status: string
  role: PropertyRole
  submissionRef: string | null
  isActive?: boolean
}

function toPartnerProperty(row: MyPropertyRow): PartnerProperty {
  return {
    id: row.id,
    name: row.name ?? 'Untitled property',
    city: row.city ?? null,
    status: row.status,
    role: row.role === 'OWNER' || row.role === 'MANAGER' || row.role === 'STAFF' ? row.role : 'STAFF',
    submissionRef: row.submissionRef ?? null,
  }
}

/** GET /me/properties — every property the signed-in user has a role on. */
export async function fetchMyProperties(accessToken?: string): Promise<PartnerProperty[]> {
  const { data } = await api.get<MyPropertyRow[]>('/me/properties', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  })
  return Array.isArray(data) ? data.map(toPartnerProperty) : []
}
