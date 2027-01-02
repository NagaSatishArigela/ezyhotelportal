import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SuperAdminUsersPage } from '@/pages/super-admin/SuperAdminUsersPage'
import { server } from '../mocks/server'
import { renderWithQuery } from '../owner/render'

const OWNER_ID = '11111111-2222-4333-8444-555555555555'
const HOTEL_ID = '46949b8d-2c2a-4429-8bde-a6a4daebda0f'

const owner = {
  id: OWNER_ID,
  name: 'Demo Owner',
  email: 'owner@ezyhotels.com',
  phone: '9000000003',
  globalRole: 'USER',
  status: 'active',
  createdAt: '2026-12-29T10:00:00Z',
  lastActiveAt: null,
  propertyRoles: [{ propertyId: HOTEL_ID, role: 'OWNER' }],
  hotels: [
    { propertyId: HOTEL_ID, propertyName: 'Sea View Inn', city: 'Visakhapatnam', propertyStatus: 'approved', role: 'OWNER' },
    { propertyId: 'h2', propertyName: 'Annex', city: 'Visakhapatnam', propertyStatus: 'pending_review', role: 'OWNER' },
  ],
}

describe('Super admin: all users', () => {
  it('shows tab counts and hotel names, not ids or role codes', async () => {
    const seen: string[] = []
    server.use(
      http.get('/api/super-admin/users', ({ request }) => {
        seen.push(new URL(request.url).search)
        return HttpResponse.json({
          items: [owner],
          total: 1,
          counts: { all: 9, owners: 2, hotel_staff: 2, guests: 2, platform: 3, suspended: 1, deleted: 0 },
        })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<SuperAdminUsersPage />)

    expect(await screen.findByText('Owner of 2 hotels')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(HOTEL_ID))).not.toBeInTheDocument()
    expect(screen.queryByText('USER')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Owners\s*2/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Platform staff\s*3/ })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /Owners/ }))
    await waitFor(() => expect(seen.some((s) => s.includes('type=owners'))).toBe(true))
  })

  it('shows a guest who signed up with a mobile number only', async () => {
    const guest = { ...owner, id: '99999999-2222-4333-8444-555555555555', name: null, email: null, phone: '9876543210', propertyRoles: [], hotels: [] }
    server.use(http.get('/api/super-admin/users', () => HttpResponse.json({ items: [guest], total: 1 })))
    const user = userEvent.setup()
    renderWithQuery(<SuperAdminUsersPage />)

    expect((await screen.findAllByText('9876543210')).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Open No name' }))
    const panel = await screen.findByRole('dialog', { name: 'No name' })
    expect(within(panel).getByText('Not given')).toBeInTheDocument()
  })

  it('asks before suspending, then sends the change', async () => {
    let body: unknown
    server.use(
      http.get('/api/super-admin/users', () => HttpResponse.json({ items: [owner], total: 1 })),
      http.patch('/api/super-admin/users/:id', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...owner, status: 'suspended' })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<SuperAdminUsersPage />)

    await user.click(await screen.findByRole('button', { name: 'Open Demo Owner' }))
    const panel = await screen.findByRole('dialog', { name: 'Demo Owner' })
    expect(within(panel).getByText('Sea View Inn')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Suspend account' }))

    const confirm = await screen.findByRole('dialog', { name: 'Suspend Demo Owner?' })
    expect(body).toBeUndefined()
    await user.click(within(confirm).getByRole('button', { name: 'Suspend account' }))
    await waitFor(() => expect(body).toEqual({ globalRole: 'USER', status: 'suspended' }))
  })

  it('still loads from an older server that refuses the new filters', async () => {
    server.use(
      http.get('/api/super-admin/users', ({ request }) =>
        new URL(request.url).searchParams.has('sort')
          ? HttpResponse.json({ message: ['property sort should not exist'] }, { status: 400 })
          : HttpResponse.json({ items: [{ ...owner, hotels: undefined }], total: 1 }),
      ),
    )
    renderWithQuery(<SuperAdminUsersPage />)
    expect(await screen.findByText('Demo Owner')).toBeInTheDocument()
    expect(screen.getByText('1 hotel')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })
})
