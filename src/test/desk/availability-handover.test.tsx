import { describe, it, expect, beforeEach, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { renderWithQuery } from './render'
import { AvailabilityPage } from '@/pages/desk/AvailabilityPage'
import { HandoverPage } from '@/pages/desk/HandoverPage'
import { usePropertyStore } from '@/store/property.store'

vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<typeof import('@tanstack/react-router')>()),
  Link: ({ children, to, className, ...rest }: { children: React.ReactNode; to: string; className?: string; 'aria-label'?: string }) => (
    <a href={to} className={className} aria-label={rest['aria-label']}>{children}</a>
  ),
}))

beforeEach(() => {
  usePropertyStore.getState().setProperties([{ id: 'prop-live', name: 'Sample', city: null, status: 'approved', role: 'OWNER', submissionRef: null }])
})

describe('Availability timeline', () => {
  it('gives every hour cell an image role and label, and shows the out-of-order reason', async () => {
    server.use(http.get('/api/owner/properties/:pid/desk/timeline', ({ request }) => {
      const date = new URL(request.url).searchParams.get('date') ?? '2026-12-25'
      const from = new Date(`${date}T00:30:00.000Z`)
      return HttpResponse.json({
        date,
        window: { from: from.toISOString(), to: new Date(from.getTime() + 24 * 3_600_000).toISOString() },
        roomTypes: [{
          roomTypeId: 'rt-ac', type: 'ac', count: 6, outOfOrder: 1, outOfOrderReason: 'AC repair', paused: false,
          hours: [0, 1].map((i) => ({ at: new Date(from.getTime() + i * 3_600_000).toISOString(), free: 5 - i })),
          bookings: [],
        }],
      })
    }))
    const user = userEvent.setup()
    renderWithQuery(<AvailabilityPage />)
    const group = await screen.findByRole('group', { name: 'AC Room: rooms free per hour' })
    const cells = within(group).getAllByRole('img')
    expect(cells).toHaveLength(2)
    expect(cells[0]).toHaveAccessibleName(/^6:00 AM: 5 of 5 free/)
    expect(screen.getByTestId('ooo-reason-ac')).toHaveTextContent('Out of order: AC repair')

    await user.click(screen.getByRole('button', { name: 'Out of order: AC Room' }))
    expect(screen.getByLabelText('Reason')).toHaveValue('AC repair')
    expect(screen.getByLabelText(/How many rooms are out of order/)).toHaveValue(1)
  })
})

describe('Handover page', () => {
  it('shows the running cash, UPI and card totals for this shift', async () => {
    renderWithQuery(<HandoverPage />)
    const totals = await screen.findByTestId('shift-totals')
    expect(totals).toHaveTextContent('Running totals this shift · since')
    expect(totals).toHaveTextContent('cash ₹2,520 · hotel UPI ₹1,260 · hotel card ₹0')
  })
})
