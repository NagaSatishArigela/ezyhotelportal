import '../radix-jsdom'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { AccountPage } from '@/pages/account/AccountPage'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'
import type { User } from '@/types'
import { server } from '../mocks/server'
import { renderWithQuery } from '../owner/render'

const me = {
  id: 'u1', name: 'Ramesh Kumar', email: 'ramesh@example.test', phone: '9848012345',
  isEmailVerified: true, isPhoneVerified: true, globalRole: 'USER', createdAt: '2026-12-01T05:00:00.000Z',
}
const owner: User = { id: 'u1', name: 'Ramesh Kumar', email: me.email, phone: me.phone, role: 'owner', avatarInitials: 'RK', onboardingStatus: 'approved' }

describe('My profile', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth(owner, 'header.e30.sig', false, 'refresh-1')
    usePropertyStore.getState().setProperties([
      { id: 'p1', name: 'Sea View Inn', city: 'Visakhapatnam', status: 'approved', role: 'OWNER', submissionRef: null },
    ])
  })

  it('shows details, hotels and devices, and saves a new name', async () => {
    const calls: string[] = []
    server.use(
      http.get('/api/me/account', () => HttpResponse.json(me)),
      http.get('/api/me/account/sessions', () => HttpResponse.json([
        { id: 's1', device: 'Chrome on Windows', createdAt: me.createdAt, lastActiveAt: me.createdAt, current: true },
        { id: 's2', device: 'Safari on iPhone or iPad', createdAt: me.createdAt, lastActiveAt: me.createdAt, current: false },
      ])),
      http.patch('/api/me/account', async ({ request }) => {
        const body = await request.json() as { name: string }
        calls.push(body.name)
        return HttpResponse.json({ ...me, name: body.name })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<AccountPage />)

    expect(await screen.findByText('ramesh@example.test')).toBeInTheDocument()
    expect(screen.getByText('98480 12345')).toBeInTheDocument()
    expect(screen.getByText('Sea View Inn')).toBeInTheDocument()
    expect(await screen.findByText('Safari on iPhone or iPad')).toBeInTheDocument()
    expect(screen.getByText('This device')).toBeInTheDocument()

    const name = screen.getByRole('textbox', { name: 'Name' })
    await user.clear(name)
    await user.type(name, 'Ramesh K')
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(calls).toEqual(['Ramesh K']))
    await waitFor(() => expect(useAuthStore.getState().user?.name).toBe('Ramesh K'))
  })

  it('names an unfinished hotel application in plain words, not as an untitled property', async () => {
    usePropertyStore.getState().setProperties([
      { id: 'p1', name: 'Sea View Inn', city: 'Visakhapatnam', status: 'approved', role: 'OWNER', submissionRef: null },
      { id: 'p2', name: 'Hill Top Stay', city: 'Araku', status: 'pending_review', role: 'OWNER', submissionRef: null },
      { id: 'p3', name: 'Untitled property', city: null, status: 'draft', role: 'OWNER', submissionRef: null },
    ])
    server.use(
      http.get('/api/me/account', () => HttpResponse.json(me)),
      http.get('/api/me/account/sessions', () => HttpResponse.json([])),
    )
    renderWithQuery(<AccountPage />)
    const items = await screen.findAllByRole('listitem')
    const text = items.map((li) => li.textContent)
    expect(text).toContain('Owner at Sea View Inn · Visakhapatnam')
    expect(text).toContain('Owner at Hill Top Stay · Araku · In review')
    expect(text).toContain('Owner at a new hotel · application not finished')
    expect(screen.queryByText(/Untitled property/)).not.toBeInTheDocument()
  })

  it('changes the password only when the new one is strong and typed twice', async () => {
    let sent: unknown
    server.use(
      http.get('/api/me/account', () => HttpResponse.json(me)),
      http.get('/api/me/account/sessions', () => HttpResponse.json([])),
      http.post('/api/me/account/password', async ({ request }) => {
        sent = await request.json()
        return HttpResponse.json({ changed: true, otherSessionsEnded: 1 })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<AccountPage />)
    await user.click(await screen.findByRole('button', { name: 'Change password' }))
    const dialog = await screen.findByRole('dialog', { name: 'Change password' })
    await user.type(within(dialog).getByLabelText(/^Current password/), 'Old@12345')
    await user.type(within(dialog).getByLabelText(/^New password\*?$/), 'weak')
    const submit = within(dialog).getByRole('button', { name: 'Change password' })
    expect(submit).toBeDisabled()
    await user.clear(within(dialog).getByLabelText(/^New password\*?$/))
    await user.type(within(dialog).getByLabelText(/^New password\*?$/), 'Fresh@2026x')
    await user.type(within(dialog).getByLabelText(/^New password again/), 'Fresh@2026x')
    await user.click(submit)
    await waitFor(() => expect(sent).toEqual({ currentPassword: 'Old@12345', newPassword: 'Fresh@2026x' }))
  })
})
