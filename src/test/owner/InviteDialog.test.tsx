import { useState } from 'react'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { InviteDialog } from '@/pages/owner/portal/OwnerTeamPage'
import { server } from '../mocks/server'
import { renderWithQuery } from './render'

function Harness() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open invite</button>
      <InviteDialog propertyId="prop-1" propertyName="The Grand Oasis" open={open} onOpenChange={setOpen} />
    </>
  )
}

describe('Invite a manager dialog', () => {
  it('creates an invite and shows the one-time code once', async () => {
    let sent: Record<string, unknown> | null = null
    server.use(
      http.post('/api/owner/properties/:pid/team/invites', async ({ request, params }) => {
        sent = { ...(await request.json() as object), propertyId: params.pid }
        return HttpResponse.json({
          invite: { id: 'inv-9', name: 'Ravi Kumar', phone: '9848012345', email: null, role: 'MANAGER', status: 'pending', expiresAt: '2026-12-31T00:00:00Z', createdAt: '2026-12-24T00:00:00Z' },
          code: 'K7Q2M9XA',
        }, { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Open invite' }))
    await user.type(screen.getByLabelText('Name'), 'Ravi Kumar')
    await user.type(screen.getByLabelText('Mobile number'), '9848012345')
    await user.click(screen.getByRole('button', { name: 'Create invite code' }))

    expect(await screen.findByTestId('invite-code')).toHaveTextContent('K7Q2M9XA')
    expect(sent).toEqual({ name: 'Ravi Kumar', phone: '9848012345', role: 'MANAGER', propertyId: 'prop-1' })
    expect(screen.getByTestId('invite-share-note')).toHaveTextContent(/Share this code with Ravi Kumar/)
    expect(screen.getByRole('button', { name: 'Copy invite code' })).toBeInTheDocument()
    expect(screen.getByText(/We won't show this code again/)).toBeInTheDocument()

    // Closing forgets the code; opening again starts a fresh invite.
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Open invite' }))
    expect(await screen.findByRole('button', { name: 'Create invite code' })).toBeInTheDocument()
    expect(screen.queryByText('K7Q2M9XA')).not.toBeInTheDocument()
  })

  it('checks the 10-digit mobile number before sending', async () => {
    let calls = 0
    server.use(http.post('/api/owner/properties/:pid/team/invites', () => { calls += 1; return HttpResponse.json({}) }))
    const user = userEvent.setup()
    renderWithQuery(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Open invite' }))
    await user.type(screen.getByLabelText('Name'), 'Ravi')
    await user.type(screen.getByLabelText('Mobile number'), '12345')
    await user.click(screen.getByRole('button', { name: 'Create invite code' }))

    expect(await screen.findByText('Enter a 10-digit mobile number')).toBeInTheDocument()
    expect(calls).toBe(0)
  })
})
