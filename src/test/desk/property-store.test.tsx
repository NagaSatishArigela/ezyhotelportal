import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePropertyStore, pickDefaultProperty } from '@/store/property.store'
import { useAuthStore } from '@/store/auth.store'
import { useActiveProperty, resolveActiveProperty } from '@/hooks/useActiveProperty'
import { partnerLandingPath, pickActiveProperty, resolvePartnerRole } from '@/lib/partner-session'
import type { PartnerProperty, User } from '@/types'

const P = (id: string, status: string, role: PartnerProperty['role'] = 'OWNER'): PartnerProperty => ({
  id, name: `Property ${id}`, city: 'Hyderabad', status, role, submissionRef: null,
})

const owner: User = { id: 'u1', name: 'Ramesh K', email: 'r@x.in', phone: '9848012345', role: 'owner', avatarInitials: 'RK', onboardingStatus: 'approved' }

describe('property store', () => {
  beforeEach(() => {
    usePropertyStore.getState().reset()
    useAuthStore.getState().logout()
  })

  it('picks the first live property when nothing is active', () => {
    usePropertyStore.getState().setProperties([P('a', 'draft'), P('b', 'approved'), P('c', 'approved')])
    expect(usePropertyStore.getState().activePropertyId).toBe('b')
  })

  it('falls back to the first property when none is live, and to null when the list is empty', () => {
    usePropertyStore.getState().setProperties([P('a', 'draft'), P('b', 'pending_review')])
    expect(usePropertyStore.getState().activePropertyId).toBe('a')
    usePropertyStore.getState().setProperties([])
    expect(usePropertyStore.getState().activePropertyId).toBeNull()
  })

  it('keeps the active property while it is still in the list, and replaces it when it is not', () => {
    const s = usePropertyStore.getState()
    s.setProperties([P('a', 'approved'), P('b', 'approved')])
    s.setActive('b')
    s.setProperties([P('a', 'approved'), P('b', 'approved'), P('c', 'draft')])
    expect(usePropertyStore.getState().activePropertyId).toBe('b')
    s.setProperties([P('a', 'approved')])
    expect(usePropertyStore.getState().activePropertyId).toBe('a')
  })

  it('ignores setActive for a property the user has no role on', () => {
    const s = usePropertyStore.getState()
    s.setProperties([P('a', 'approved')])
    s.setActive('someone-else')
    expect(usePropertyStore.getState().activePropertyId).toBe('a')
  })

  it('reset and logout clear the list', () => {
    usePropertyStore.getState().setProperties([P('a', 'approved')])
    useAuthStore.getState().setAuth(owner, 'tok')
    useAuthStore.getState().logout()
    expect(usePropertyStore.getState().properties).toEqual([])
    expect(usePropertyStore.getState().activePropertyId).toBeNull()
  })

  it('pickDefaultProperty prefers approved', () => {
    expect(pickDefaultProperty([P('a', 'draft'), P('b', 'approved')])?.id).toBe('b')
    expect(pickDefaultProperty([])).toBeNull()
  })
})

describe('useActiveProperty', () => {
  beforeEach(() => {
    usePropertyStore.getState().reset()
    useAuthStore.getState().logout()
  })

  it('returns owner flags for an OWNER role on a live property', () => {
    usePropertyStore.getState().setProperties([P('a', 'approved', 'OWNER')])
    const { result } = renderHook(() => useActiveProperty())
    expect(result.current).toMatchObject({ propertyId: 'a', role: 'OWNER', isOwner: true, isManager: false, isLive: true })
    expect(result.current.property?.name).toBe('Property a')
  })

  it('treats MANAGER and STAFF as managers and follows setActive', () => {
    usePropertyStore.getState().setProperties([P('m', 'approved', 'MANAGER'), P('s', 'suspended', 'STAFF')])
    const { result } = renderHook(() => useActiveProperty())
    expect(result.current).toMatchObject({ propertyId: 'm', isOwner: false, isManager: true, isLive: true })
    act(() => usePropertyStore.getState().setActive('s'))
    expect(result.current).toMatchObject({ propertyId: 's', role: 'STAFF', isManager: true, isLive: false })
  })

  it('falls back to the auth user when /me/properties was not loaded', () => {
    expect(resolveActiveProperty([], null, { role: 'owner', propertyId: 'legacy', onboardingStatus: 'approved' })).toMatchObject({
      propertyId: 'legacy', property: null, isOwner: true, isLive: true,
    })
    expect(resolveActiveProperty([], null, null)).toMatchObject({ propertyId: null, role: null, isLive: false })
  })
})

describe('partner session helpers', () => {
  it('a user who owns nothing but runs a desk is a manager', () => {
    expect(resolvePartnerRole([P('a', 'approved', 'MANAGER')])).toBe('manager')
    expect(resolvePartnerRole([P('a', 'approved', 'MANAGER'), P('b', 'draft', 'OWNER')])).toBe('owner')
    expect(resolvePartnerRole([])).toBe('owner')
  })

  it('remembers the preferred property when it is still valid', () => {
    const list = [P('a', 'approved'), P('b', 'approved')]
    expect(pickActiveProperty(list, 'b')?.id).toBe('b')
    expect(pickActiveProperty(list, 'gone')?.id).toBe('a')
  })

  it('routes managers to Today and owners by property status', () => {
    expect(partnerLandingPath({ role: 'manager', onboardingStatus: 'not_started' })).toBe('/owner/today')
    expect(partnerLandingPath({ role: 'owner', onboardingStatus: 'approved' })).toBe('/owner/today')
    expect(partnerLandingPath({ role: 'owner', onboardingStatus: 'submitted' })).toBe('/owner/status')
    expect(partnerLandingPath({ role: 'owner', onboardingStatus: 'in_progress' })).toBe('/owner/onboarding/step1')
  })
})
