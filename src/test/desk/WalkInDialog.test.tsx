import { describe, it, expect } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { freeRoomsFixture } from '../mocks/desk-fixtures'
import { WalkInDialog } from '@/components/desk/WalkInDialog'
import { renderWithQuery } from './render'

function renderDialog(props: { minHours?: number; maxHours?: number; requireId?: boolean } = {}) {
  return renderWithQuery(
    <WalkInDialog open onOpenChange={() => {}} propertyId="prop-live" inHouse={[{ roomNumber: '101', guestName: 'Meera J' }]} {...props} />,
  )
}

describe('WalkInDialog', () => {
  it('shows the price from the server and has no price field', async () => {
    const user = userEvent.setup()
    renderDialog()
    const ac = await screen.findByRole('radio', { name: /AC Room/ })
    expect(screen.getByRole('radio', { name: /Suite/ })).toBeDisabled()
    expect(screen.queryByLabelText(/price/i)).toBeNull()

    await user.click(ac)
    const price = screen.getByTestId('walkin-price')
    expect(within(price).getByText('₹1,260')).toBeInTheDocument()
    expect(price).toHaveTextContent('Room ₹1,200 + GST ₹60')
    expect(price).toHaveTextContent('for 3 hours')
    expect(price).not.toHaveTextContent('for hourly')
  })

  it('says the hours, never the booking type, in the price line', async () => {
    server.use(http.get('/api/owner/properties/:pid/desk/free-rooms', ({ request }) => {
      const hours = Number(new URL(request.url).searchParams.get('hours'))
      return HttpResponse.json([{ ...freeRoomsFixture[0], quote: { ...freeRoomsFixture[0].quote!, hours, label: 'hourly' } }])
    }))
    const user = userEvent.setup()
    renderDialog()
    await user.selectOptions(screen.getByLabelText('How long'), '5')
    await user.click(await screen.findByRole('radio', { name: /AC Room/ }))
    await waitFor(() => expect(screen.getByTestId('walkin-price')).toHaveTextContent('for 5 hours'))
  })

  it('takes the hours list from the desk limits, not the public availability endpoint', async () => {
    let publicCalls = 0
    server.use(
      http.get('/api/public/properties/:pid/availability', () => { publicCalls += 1; return HttpResponse.json({ minHours: 3, maxHours: 24, slots: [] }) }),
      http.get('/api/owner/properties/:pid/desk/free-rooms', () => HttpResponse.json([{ ...freeRoomsFixture[0], minHours: 1, maxHours: 48 }])),
    )
    renderDialog({ minHours: 1, maxHours: 48 })
    const select = screen.getByLabelText('How long') as HTMLSelectElement
    await waitFor(() => expect(Array.from(select.options).map((o) => o.value)).toEqual([
      ...Array.from({ length: 24 }, (_, i) => String(i + 1)), '48',
    ]))
    expect(publicCalls).toBe(0)
  })

  it('does not require the ID box when the hotel does not require an ID', async () => {
    renderDialog({ requireId: false })
    await screen.findByRole('radio', { name: /AC Room/ })
    expect(screen.queryByLabelText(/I have seen the original ID/)).toBeNull()
  })

  it('offers lengths from the hotel minimum', async () => {
    renderDialog()
    const select = screen.getByLabelText('How long') as HTMLSelectElement
    await waitFor(() => expect(select.options[0].textContent).toBe('2 hours'))
    expect(Array.from(select.options).map((o) => o.value)).toContain('168')
  })

  it('submits the walk-in with the payment method and no price', async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post('/api/owner/properties/:pid/desk/walk-ins', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ id: 'bk-walk' })
      }),
    )
    const user = userEvent.setup()
    renderDialog()
    await user.click(await screen.findByRole('radio', { name: /AC Room/ }))
    await user.type(screen.getByLabelText('Guest name'), 'Kiran R')
    await user.type(screen.getByLabelText('Mobile number'), '+91 98480 12345')
    await user.type(screen.getByLabelText('Room number'), '105')
    await user.type(screen.getByLabelText('Last 4 digits of ID'), '3310')
    await user.click(screen.getByLabelText(/I have seen the original ID/))
    await user.click(screen.getByRole('radio', { name: 'Hotel UPI' }))
    await user.type(screen.getByLabelText(/UPI reference/), 'UPI-778812')
    await user.click(screen.getByRole('button', { name: /Check in · collect ₹1,260/ }))

    await waitFor(() => expect(body).not.toBeNull())
    expect(body).toMatchObject({
      roomTypeId: 'rt-ac',
      hours: 3,
      guestName: 'Kiran R',
      guestPhone: '9848012345',
      guestCount: 1,
      guestIdType: 'aadhaar',
      guestIdLast4: '3310',
      nationality: 'Indian',
      idSeen: true,
      roomNumber: '105',
      payment: { method: 'hotel_upi', reference: 'UPI-778812' },
    })
    for (const k of ['totalPaise', 'pricePaise', 'amountPaise', 'basePaise', 'price']) expect(body).not.toHaveProperty(k)
  })

  it('blocks a room number that is already in use', async () => {
    const user = userEvent.setup()
    renderDialog()
    await user.click(await screen.findByRole('radio', { name: /AC Room/ }))
    await user.type(screen.getByLabelText('Guest name'), 'Kiran R')
    await user.type(screen.getByLabelText('Mobile number'), '9848012345')
    await user.type(screen.getByLabelText('Room number'), '101')
    await user.click(screen.getByRole('button', { name: /Check in/ }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Room 101 is occupied by Meera J. Pick another room.'))
  })
})
