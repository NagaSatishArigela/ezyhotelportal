import { describe, expect, it } from 'vitest'
import { accountStatus, hotelStatus, hotelsSummary, initials, personType, platformRole, timeAgo } from '@/lib/directory-labels'
import { SUPER_ADMIN_NAV, currentNavPage, isNavActive } from '@/lib/super-admin-nav'

describe('super admin list labels', () => {
  it('shows plain words for hotel and account statuses, never codes', () => {
    expect(hotelStatus('approved')).toEqual({ label: 'Live', tone: 'green' })
    expect(hotelStatus('needs_revision').label).toBe('Changes asked')
    expect(hotelStatus('pending_review').label).toBe('Waiting for review')
    expect(hotelStatus('some_new_state').label).toBe('Some new state')
    expect(accountStatus('deleted').label).toBe('Removed')
    expect(platformRole('SUPER_ADMIN')).toBe('Super admin')
  })

  it('says who a person is from platform role first, then hotel roles', () => {
    expect(personType({ globalRole: 'ADMIN', hotels: [{ role: 'OWNER' }] }).label).toBe('Admin')
    expect(personType({ globalRole: 'USER', hotels: [{ role: 'STAFF' }, { role: 'OWNER' }] }).label).toBe('Owner')
    expect(personType({ globalRole: 'USER', propertyRoles: [{ role: 'MANAGER' }] }).label).toBe('Hotel staff')
    expect(personType({ globalRole: 'USER', hotels: [] }).label).toBe('Guest')
    // Roles on hotels that were deleted still count.
    expect(personType({ globalRole: 'USER', hotels: [], propertyRoles: [{ role: 'OWNER' }] }).label).toBe('Owner')
  })

  it('sums up hotels by name, never by id', () => {
    const h = (propertyName: string, role = 'OWNER') => ({ propertyName, role })
    expect(hotelsSummary({ hotels: [] })).toBeNull()
    expect(hotelsSummary({ hotels: [h('Sea View Inn')] })).toBe('Sea View Inn')
    expect(hotelsSummary({ hotels: [h('A'), h('B'), h('C')] })).toBe('Owner of 3 hotels')
    expect(hotelsSummary({ hotels: [h('A'), h('B', 'STAFF')] })).toBe('2 hotels')
    expect(hotelsSummary({ hotels: [], propertyRoles: [{ propertyId: 'x', role: 'OWNER' }] })).toBe('Hotel no longer listed')
    expect(hotelsSummary({ hotels: [], propertyRoles: [{ propertyId: 'x', role: 'OWNER' }, { propertyId: 'y', role: 'OWNER' }] })).toBe('2 hotels no longer listed')
    // An older server sends roles only.
    expect(hotelsSummary({ propertyRoles: [{ role: 'OWNER' }, { role: 'OWNER' }] })).toBe('2 hotels')
  })

  it('makes initials and relative times', () => {
    expect(initials('Ravi Kumar', 'x@y.com')).toBe('RK')
    expect(initials(null, 'jajam@example.com')).toBe('JE')
    const now = new Date('2026-12-31T10:00:00Z')
    expect(timeAgo('2026-12-31T09:58:00Z', now)).toBe('2 min ago')
    expect(timeAgo('2026-12-30T08:00:00Z', now)).toBe('Yesterday')
    expect(timeAgo(null, now)).toBe('Never')
  })
})

describe('super admin menu', () => {
  it('starts with Dashboard and groups the rest', () => {
    expect(SUPER_ADMIN_NAV[0].items[0].label).toBe('Dashboard')
    expect(SUPER_ADMIN_NAV.map((g) => g.label)).toEqual([null, 'Operations', 'Directory', 'Money', 'Platform'])
    const icons = SUPER_ADMIN_NAV.flatMap((g) => g.items.map((i) => i.icon))
    expect(new Set(icons).size).toBe(icons.length)
  })

  it('lights one item for the disputes tab of bookings', () => {
    expect(isNavActive('/super-admin/disputes', '/super-admin/bookings', 'disputes')).toBe(true)
    expect(isNavActive('/super-admin/bookings', '/super-admin/bookings', 'disputes')).toBe(false)
    expect(isNavActive('/super-admin/bookings', '/super-admin/bookings', undefined)).toBe(true)
    expect(currentNavPage('/super-admin/owners', undefined)).toEqual({ group: 'Directory', label: 'Owners' })
  })
})
