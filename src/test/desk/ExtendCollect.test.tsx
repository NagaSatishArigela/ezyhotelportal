import { describe, it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { deskBooking, deskExtensionQuote } from '../mocks/desk-fixtures'
import { ExtendModal } from '@/components/desk/ExtendModal'
import { CollectModal } from '@/components/desk/CollectModal'
import { renderWithQuery } from './render'

const inHouse = deskBooking({ id: 'bk-in', guestName: 'Meera J', status: 'checked_in', roomNumber: '101' })

describe('ExtendModal', () => {
  it('limits the hours to what is free and shows the new length from the quote', async () => {
    renderWithQuery(<ExtendModal open onOpenChange={() => {}} propertyId="prop-live" booking={inHouse} />)
    const select = screen.getByLabelText('Extra time') as HTMLSelectElement
    await waitFor(() => expect(Array.from(select.options).map((o) => o.value)).toEqual(['1', '2', '3', '4']))
    const quote = screen.getByTestId('extend-quote')
    await waitFor(() => expect(quote).toHaveTextContent('stay becomes 4 hours'))
    expect(quote).toHaveTextContent('To collect ₹420')
    expect(quote).toHaveTextContent('room ₹400 + GST ₹20')
    expect(quote).toHaveTextContent('Free for up to 4 hours more')
  })

  it('sends hours and the desk payment, never a price', async () => {
    let body: Record<string, unknown> | null = null
    server.use(http.post('/api/owner/properties/:pid/bookings/:id/extend', async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>
      const q = deskExtensionQuote(2)
      return HttpResponse.json({ booking: inHouse, extension: { id: 'e', hoursAdded: 2 }, deskPayment: { id: 'd', method: 'cash', amountPaise: q.totalPaise }, quote: q })
    }))
    const user = userEvent.setup()
    renderWithQuery(<ExtendModal open onOpenChange={() => {}} propertyId="prop-live" booking={inHouse} />)
    await user.selectOptions(screen.getByLabelText('Extra time'), '2')
    await user.click(await screen.findByRole('button', { name: 'Extend · collect ₹840' }))
    await waitFor(() => expect(body).toEqual({ hours: 2, payment: { method: 'cash' } }))
  })

  it('blocks the extension when the room is not free for any extra time', async () => {
    server.use(http.post('/api/owner/properties/:pid/bookings/:id/extend/quote', async ({ request }) => {
      const { hours } = (await request.json()) as { hours: number }
      return HttpResponse.json({ ...deskExtensionQuote(hours, 0), available: false })
    }))
    renderWithQuery(<ExtendModal open onOpenChange={() => {}} propertyId="prop-live" booking={inHouse} />)
    expect(await screen.findByText(/can’t be extended/)).toBeInTheDocument()
    expect(screen.getByLabelText('Extra time')).toBeDisabled()
    expect(screen.getByRole('button', { name: /Extend/ })).toBeDisabled()
  })
})

describe('CollectModal', () => {
  it('shows the amount due and sends only the method and reference', async () => {
    let body: Record<string, unknown> | null = null
    let closed = false
    server.use(http.post('/api/owner/properties/:pid/bookings/:id/collect', async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>
      return HttpResponse.json({ deskPayment: { id: 'd', method: 'hotel_card', amountPaise: 42000 } })
    }))
    const user = userEvent.setup()
    renderWithQuery(
      <CollectModal open onOpenChange={(o) => { if (!o) closed = true }} propertyId="prop-live" booking={{ ...inHouse, amountDuePaise: 42000 }} />,
    )
    expect(screen.getByTestId('collect-amount')).toHaveTextContent('Amount due ₹420')
    expect(screen.queryByRole('spinbutton')).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Hotel card' }))
    await user.type(screen.getByLabelText(/Card slip number/), 'SLIP-22')
    await user.click(screen.getByRole('button', { name: 'Collect ₹420' }))
    await waitFor(() => expect(body).toEqual({ method: 'hotel_card', reference: 'SLIP-22' }))
    await waitFor(() => expect(closed).toBe(true))
  })
})
