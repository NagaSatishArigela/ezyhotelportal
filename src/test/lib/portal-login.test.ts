import { beforeEach, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { portalLogin } from '@/lib/portal-api'
vi.mock('@/lib/api', () => ({ api: { post: vi.fn(), get: vi.fn() } }))
const profile = { id: 'user-1', name: 'Tester', email: 'test@example.com', phone: '', globalRole: 'USER', status: 'active' }
const tokens = { accessToken: 'fresh-token', refreshToken: 'refresh-token', expiresIn: 3600, tokenType: 'Bearer' }
beforeEach(() => { vi.resetAllMocks(); vi.mocked(api.post).mockResolvedValue({ data: { user: profile, tokens } }) })

it('an applicant with a submitted application is an owner on the status page, with no permissions', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [{ propertyId: 'p', name: 'Hotel', status: 'pending_review', isApplicant: true, role: null, permissions: [] }] })
  const result = await portalLogin('test@example.com', 'password')
  expect(result.user.role).toBe('owner')
  expect(result.user.onboardingStatus).toBe('submitted')
  expect(result.user.propertyId).toBe('p')
  expect(result.properties?.[0]).toMatchObject({ id: 'p', role: 'OWNER', permissions: [] })
  expect(api.get).toHaveBeenCalledWith('/me/properties', { headers: { Authorization: 'Bearer fresh-token' } })
})

it('an approved hotel admin works the desk as a manager, never as a platform admin', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [{ id: 'p', propertyId: 'p', name: 'Hotel', status: 'approved', isApplicant: false, role: 'HOTEL_ADMIN', permissions: ['view_bookings'] }] })
  const result = await portalLogin('test@example.com', 'password')
  expect(result.user.role).toBe('manager')
  expect(result.user.propertyId).toBe('p')
  expect(result.properties?.[0].permissions).toEqual(['view_bookings'])
})

it('fails login closed when neither property lookup answers', async () => {
  vi.mocked(api.get).mockRejectedValue(new Error('Unavailable'))
  await expect(portalLogin('test@example.com', 'password')).rejects.toThrow('Unable to load your account status')
})

it('retains super admin global access without membership lookup', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: { user: { ...profile, globalRole: 'SUPER_ADMIN' }, tokens } })
  expect((await portalLogin('test@example.com', 'password')).user.role).toBe('super_admin')
  expect(api.get).not.toHaveBeenCalled()
})
