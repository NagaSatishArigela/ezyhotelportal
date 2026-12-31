import { describe, it, expect, beforeEach } from 'vitest'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'
import { guardPartnerPath, isOwnerOnlyPath } from '@/lib/partner-session'
import type { PartnerProperty, User } from '@/types'

const user = (role: User['role']): User => ({
  id: 'u1', name: 'Suresh M', email: 's@x.in', phone: '9912144567', role, avatarInitials: 'SM', onboardingStatus: 'approved', propertyId: 'p1',
})
const prop = (id: string, role: PartnerProperty['role']): PartnerProperty => ({ id, name: id, city: null, status: 'approved', role, submissionRef: null })

function redirectTarget(fn: () => void): string | null {
  try {
    fn()
    return null
  } catch (e) {
    const r = e as { options?: { to?: string }; to?: string }
    return r.options?.to ?? r.to ?? 'thrown'
  }
}

describe('owner-only routes', () => {
  beforeEach(() => {
    useAuthStore.getState().logout()
  })

  it('knows which paths are owner-only', () => {
    for (const p of ['/owner/properties', '/owner/analytics', '/owner/payouts', '/owner/team', '/owner/settings', '/owner/team/invite']) {
      expect(isOwnerOnlyPath(p)).toBe(true)
    }
    for (const p of ['/owner/today', '/owner/bookings', '/owner/bookings/abc', '/owner/rooms', '/owner/reviews', '/owner/disputes', '/owner/availability']) {
      expect(isOwnerOnlyPath(p)).toBe(false)
    }
  })

  it('sends a manager from owner-only pages to Today', () => {
    useAuthStore.getState().setAuth(user('manager'), 'tok')
    usePropertyStore.getState().setProperties([prop('p1', 'MANAGER')])
    expect(redirectTarget(() => guardPartnerPath('/owner/analytics'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/team'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/properties'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/today'))).toBeNull()
    expect(redirectTarget(() => guardPartnerPath('/owner/bookings/abc'))).toBeNull()
  })

  it('keeps front desk staff off prices, reviews and disputes', () => {
    useAuthStore.getState().setAuth(user('manager'), 'tok')
    usePropertyStore.getState().setProperties([prop('p1', 'STAFF')])
    expect(redirectTarget(() => guardPartnerPath('/owner/rooms'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/reviews'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/disputes'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/register'))).toBeNull()
  })

  it('lets an owner through, except owner pages of a property they only manage', () => {
    useAuthStore.getState().setAuth(user('owner'), 'tok')
    usePropertyStore.getState().setProperties([prop('p1', 'OWNER'), prop('p2', 'MANAGER')])
    expect(redirectTarget(() => guardPartnerPath('/owner/payouts'))).toBeNull()
    usePropertyStore.getState().setActive('p2')
    expect(redirectTarget(() => guardPartnerPath('/owner/payouts'))).toBe('/owner/today')
    expect(redirectTarget(() => guardPartnerPath('/owner/properties'))).toBeNull()
  })
})

describe('partner nav groups', () => {
  const badges = { attention: 3, handover: 1, formC: 2 }
  it('matches the prototype groups and hides Business from managers', async () => {
    const { buildNavGroups } = await import('@/components/partner/nav')
    const manager = buildNavGroups({ isOwner: false, isLive: true, isOwnerUser: false, badges })
    expect(manager.map((g) => g.title)).toEqual(['Front desk', 'Shift', 'Property'])
    expect(manager[0].items.map((i) => [i.label, i.badge ?? 0])).toEqual([['Today', 3], ['Bookings', 0], ['Availability', 0]])
    expect(manager[1].items.map((i) => [i.label, i.badge ?? 0])).toEqual([['Shift handover', 1], ['Day close', 0], ['Guest register', 2]])

    const owner = buildNavGroups({ isOwner: true, isLive: true, isOwnerUser: true, badges })
    expect(owner.map((g) => g.title)).toEqual(['Front desk', 'Shift', 'Property', 'Business'])
    expect(owner[3].items.map((i) => i.label)).toEqual(['All properties', 'Analytics', 'Payouts', 'Team', 'Settings'])
  })

  it('shows front desk staff only the desk and shift pages', async () => {
    const { buildNavGroups } = await import('@/components/partner/nav')
    const staff = buildNavGroups({ isOwner: false, isLive: true, isOwnerUser: false, isStaff: true, badges })
    expect(staff.map((g) => g.title)).toEqual(['Front desk', 'Shift'])
  })

  it("drops pages the hotel's permissions don't give", async () => {
    const { buildNavGroups } = await import('@/components/partner/nav')
    const groups = buildNavGroups({ isOwner: false, isLive: true, isOwnerUser: false, badges, allows: (href) => href !== '/owner/bookings' && !href.startsWith('/owner/re') })
    expect(groups.flatMap((g) => g.items.map((i) => i.label))).not.toContain('Bookings')
    expect(groups.flatMap((g) => g.items.map((i) => i.label))).not.toContain('Reviews')
  })

  it('puts the desk search and buttons on desk pages only', async () => {
    const { isDeskPath } = await import('@/components/partner/nav')
    expect(isDeskPath('/owner/today')).toBe(true)
    expect(isDeskPath('/owner/bookings/abc')).toBe(true)
    expect(isDeskPath('/owner/settings')).toBe(false)
    expect(isDeskPath('/owner/team')).toBe(false)
  })
})

describe('joining a team', () => {
  it('a new account that only joined as manager gets the manager portal and lands on Today', async () => {
    const { portalRoleFor, partnerLandingPath, withJoined } = await import('@/lib/partner-session')
    const list = withJoined([], prop('p9', 'MANAGER'))
    expect(list.map((p) => p.id)).toEqual(['p9'])
    const role = portalRoleFor('USER', list)
    expect(role).toBe('manager')
    expect(partnerLandingPath({ role, onboardingStatus: 'in_progress' })).toBe('/owner/today')
  })

  it('an owner who joins another hotel stays an owner; staff accounts keep their role', async () => {
    const { portalRoleFor, withJoined } = await import('@/lib/partner-session')
    const list = withJoined([prop('p1', 'OWNER')], prop('p9', 'STAFF'))
    expect(list).toHaveLength(2)
    expect(withJoined(list, prop('p9', 'STAFF'))).toHaveLength(2)
    expect(portalRoleFor('USER', list)).toBe('owner')
    expect(portalRoleFor('ADMIN', list)).toBe('admin')
  })
})
