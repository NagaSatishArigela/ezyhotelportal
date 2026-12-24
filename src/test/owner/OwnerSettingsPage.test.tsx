import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { OwnerSettingsPage } from '@/pages/owner/portal/OwnerSettingsPage'
import { server } from '../mocks/server'
import { ownerSettingsFixture } from '../mocks/owner-handlers'
import { renderWithQuery } from './render'

const active = vi.hoisted(() => ({
  value: { propertyId: 'prop-1', property: null, role: 'OWNER', isOwner: true, isManager: false, isLive: true } as Record<string, unknown>,
}))
vi.mock('@/hooks/useActiveProperty', () => ({ useActiveProperty: () => active.value }))

describe('Owner settings', () => {
  it('sends the new M11 fields when saved', async () => {
    let sent: Record<string, unknown> | null = null
    server.use(
      http.patch('/api/owner/properties/:pid/settings', async ({ request }) => {
        sent = await request.json() as Record<string, unknown>
        return HttpResponse.json({ ...ownerSettingsFixture, ...sent })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<OwnerSettingsPage />)

    const minStay = await screen.findByLabelText('Minimum stay')
    expect(screen.queryByTestId('buffer-tradeoff-note')).not.toBeInTheDocument()

    await user.selectOptions(minStay, '1')
    expect(screen.getByTestId('buffer-tradeoff-note')).toHaveTextContent('busy 90 minutes')
    await user.selectOptions(screen.getByLabelText('Cleaning time between stays'), '15')
    await user.click(screen.getByLabelText('Night desk: accept app check-ins 24 hours a day'))
    await user.click(screen.getByLabelText('Let managers see revenue and payouts'))
    await user.selectOptions(screen.getByLabelText('Minimum guest age'), '21')
    await user.click(screen.getByLabelText('WhatsApp me when a no-show is reinstated or a dispute arrives'))

    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save settings' }))

    await waitFor(() => expect(sent).not.toBeNull())
    expect(sent).toMatchObject({
      minBookingHours: 1,
      cleaningBufferMinutes: 15,
      checkinFrom: '06:00',
      checkinTo: '22:00',
      nightDesk: true,
      requireGuestId: true,
      managersSeeRevenue: true,
      couplesWelcome: true,
      localIdAccepted: false,
      minGuestAge: 21,
      dailyReportEmail: true,
      whatsappAlerts: false,
      isActive: true,
    })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument())
  })

  it('offers only 1, 2 or 3 hours as the minimum stay', async () => {
    renderWithQuery(<OwnerSettingsPage />)
    const minStay = await screen.findByLabelText('Minimum stay')
    const values = Array.from((minStay as HTMLSelectElement).options).map((o) => o.value)
    expect(values).toEqual(['1', '2', '3'])
  })

  it('blocks a check-in window that ends before it starts', async () => {
    let calls = 0
    server.use(http.patch('/api/owner/properties/:pid/settings', () => { calls += 1; return HttpResponse.json(ownerSettingsFixture) }))
    const user = userEvent.setup()
    renderWithQuery(<OwnerSettingsPage />)

    const to = await screen.findByLabelText('Last check-in')
    fireEvent.change(to, { target: { value: '05:00' } })
    await user.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(await screen.findByText('The last check-in time must be after the first.')).toBeInTheDocument()
    expect(calls).toBe(0)
  })

  it('tells managers that settings are owner-only', () => {
    active.value = { ...active.value, role: 'MANAGER', isOwner: false, isManager: true }
    renderWithQuery(<OwnerSettingsPage />)
    expect(screen.getByText('Only the owner can see property settings')).toBeInTheDocument()
    active.value = { ...active.value, role: 'OWNER', isOwner: true, isManager: false }
  })
})
