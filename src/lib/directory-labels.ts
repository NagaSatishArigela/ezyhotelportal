/**
 * Plain words for the super admin's lists: no database codes or ids on screen.
 */

export type BadgeTone = 'green' | 'amber' | 'red' | 'grey' | 'teal' | 'dark'

export interface Label {
  label: string
  tone: BadgeTone
}

const HOTEL_STATUS: Record<string, Label> = {
  approved: { label: 'Live', tone: 'green' },
  pending_review: { label: 'Waiting for review', tone: 'amber' },
  escalated: { label: 'Escalated', tone: 'amber' },
  needs_revision: { label: 'Changes asked', tone: 'teal' },
  draft: { label: 'Draft', tone: 'grey' },
  suspended: { label: 'Suspended', tone: 'red' },
  rejected: { label: 'Rejected', tone: 'red' },
}

export function hotelStatus(status: string): Label {
  return HOTEL_STATUS[status] ?? { label: humanize(status), tone: 'grey' }
}

const ACCOUNT_STATUS: Record<string, Label> = {
  active: { label: 'Active', tone: 'green' },
  suspended: { label: 'Suspended', tone: 'red' },
  deleted: { label: 'Removed', tone: 'grey' },
}

export function accountStatus(status: string): Label {
  return ACCOUNT_STATUS[status] ?? { label: humanize(status), tone: 'grey' }
}

const HOTEL_ROLE: Record<string, string> = {
  OWNER: 'Owner',
  HOTEL_ADMIN: 'Hotel admin',
  MANAGER: 'Manager',
  STAFF: 'Front desk',
}

export function hotelRole(role: string): string {
  return HOTEL_ROLE[role] ?? humanize(role)
}

const PLATFORM_ROLE: Record<string, string> = {
  SUPER_ADMIN: 'Super admin',
  ADMIN: 'Admin',
  SUPPORT: 'Support',
  USER: 'No platform access',
}

export function platformRole(role: string): string {
  return PLATFORM_ROLE[role] ?? humanize(role)
}

interface PersonLike {
  globalRole: string
  propertyRoles?: { role: string }[]
  hotels?: { role: string }[]
}

/** Hotel roles that point at hotels the server could no longer find (deleted rows). */
function unlisted(p: { hotels?: { propertyId?: string }[]; propertyRoles?: { propertyId?: string }[] }): number {
  if (!p.hotels || !p.propertyRoles) return 0
  const listed = new Set(p.hotels.map((h) => h.propertyId))
  return p.propertyRoles.filter((r) => !listed.has(r.propertyId)).length
}

/** Who the person is to EzyHotels, in one word or two. */
export function personType(p: PersonLike): Label {
  if (p.globalRole === 'SUPER_ADMIN') return { label: 'Super admin', tone: 'dark' }
  if (p.globalRole === 'ADMIN') return { label: 'Admin', tone: 'dark' }
  if (p.globalRole === 'SUPPORT') return { label: 'Support', tone: 'dark' }
  // A role on a hotel that no longer exists still says what the person was.
  const roles = [...(p.hotels ?? []), ...(p.propertyRoles ?? [])].map((r) => r.role)
  if (roles.includes('OWNER')) return { label: 'Owner', tone: 'amber' }
  if (roles.length) return { label: 'Hotel staff', tone: 'teal' }
  return { label: 'Guest', tone: 'grey' }
}

interface HotelsLike {
  hotels?: { propertyId?: string; propertyName: string; role: string }[]
  propertyRoles?: { propertyId?: string; role: string }[]
}

/** "Sea View Inn" for one hotel, "Owner of 3 hotels" or "3 hotels" for more; null for none. */
export function hotelsSummary(p: HotelsLike): string | null {
  if (p.hotels) {
    if (p.hotels.length === 0) {
      const gone = unlisted(p)
      if (!gone) return null
      return gone === 1 ? 'Hotel no longer listed' : `${gone} hotels no longer listed`
    }
    if (p.hotels.length === 1) return p.hotels[0].propertyName
    const allOwned = p.hotels.every((h) => h.role === 'OWNER')
    return allOwned ? `Owner of ${p.hotels.length} hotels` : `${p.hotels.length} hotels`
  }
  const n = p.propertyRoles?.length ?? 0
  if (!n) return null
  return n === 1 ? '1 hotel' : `${n} hotels`
}

export function initials(name: string | null | undefined, fallback: string): string {
  const source = (name ?? '').trim() || fallback
  const parts = source.split(/[\s@.]+/).filter(Boolean)
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?').slice(0, 2)
}

/** 30 Dec 2026 */
export function shortDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", else the date. */
export function timeAgo(value: string | null | undefined, now: Date = new Date()): string {
  if (!value) return 'Never'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  const minutes = Math.floor((now.getTime() - d.getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Yesterday'
  if (days < 30) return `${days} days ago`
  return shortDate(value)
}

function humanize(code: string): string {
  const words = code.replace(/[_-]+/g, ' ').toLowerCase().trim()
  return words ? words[0].toUpperCase() + words.slice(1) : '—'
}
