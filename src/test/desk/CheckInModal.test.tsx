import { describe, it, expect } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { deskBooking } from '../mocks/desk-fixtures'
import { CheckInModal } from '@/components/desk/CheckInModal'
import { validateCheckIn } from '@/lib/desk/validation'
import { renderWithQuery } from './render'

const booking = deskBooking({ id: 'bk-1', guestName: 'Lakshmi N', guestCount: 2 })
const inHouse = [{ roomNumber: '101', guestName: 'Meera J' }]

function renderModal(requireId?: boolean) {
  return renderWithQuery(
    <CheckInModal open onOpenChange={() => {}} propertyId="prop-live" booking={booking} inHouse={inHouse} requireId={requireId} />,
  )
}

const expectAlert = (text: string) => waitFor(() => expect(screen.getByRole('alert').textContent).toBe(text))

describe('CheckInModal', () => {
  it('shows the prototype messages one at a time, in order', async () => {
    const user = userEvent.setup()
    renderModal()
    const submit = screen.getByRole('button', { name: 'Check in' })
    const room = screen.getByLabelText(/^Room number/)

    await user.click(submit)
    await expectAlert('Enter the room number you are giving the guest.')

    await user.type(room, '101')
    await user.click(submit)
    await expectAlert('Room 101 is occupied by Meera J. Pick another room.')

    await user.clear(room)
    await user.type(room, '104')
    await user.click(submit)
    await expectAlert('Enter the last 4 digits of the ID (numbers only).')

    await user.type(screen.getByLabelText('Last 4 digits of ID'), '4821')
    await user.selectOptions(screen.getByLabelText('Nationality'), 'Germany')
    await user.click(submit)
    await expectAlert('Foreign guests must show a passport.')

    await user.selectOptions(screen.getByLabelText('ID type'), 'passport')
    await user.click(submit)
    await expectAlert('Confirm you have seen the original ID.')

    await user.click(screen.getByLabelText(/I have seen the original ID/))
    const adults = screen.getByLabelText('Adults staying')
    await user.clear(adults)
    await user.type(adults, '4')
    await user.click(submit)
    await expectAlert('Adults must be between 1 and 3.')
  })

  it('sends the check-in and shows the server message inline when it refuses', async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post('/api/owner/properties/:pid/bookings/:id/check-in', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(
          { success: false, statusCode: 409, error: { statusCode: 409, message: 'Room 104 is already given to an in-house guest.' } },
          { status: 409 },
        )
      }),
    )
    const user = userEvent.setup()
    renderModal()
    await user.type(screen.getByLabelText(/^Room number/), '104')
    await user.type(screen.getByLabelText('Last 4 digits of ID'), '4821')
    await user.click(screen.getByLabelText(/I have seen the original ID/))
    await user.click(screen.getByRole('button', { name: 'Check in' }))

    await expectAlert('Room 104 is already given to an in-house guest.')
    expect(body).toMatchObject({ roomNumber: '104', guestIdType: 'aadhaar', guestIdLast4: '4821', nationality: 'Indian', guestCount: 2, idSeen: true })
  })

  it('skips the ID checks when the hotel does not require an ID', () => {
    const f = { roomNumber: '104', adults: '2', idType: 'aadhaar' as const, last4: '', nationality: 'Indian', seen: false }
    expect(validateCheckIn(f, { bookedGuests: 2, requireId: false, inHouse })).toBeNull()
    expect(validateCheckIn(f, { bookedGuests: 2, requireId: true, inHouse })).toBe('Enter the last 4 digits of the ID (numbers only).')
  })

  it('picks the nationality from a list and asks for the country only for "Other country"', async () => {
    let body: Record<string, unknown> | null = null
    server.use(http.post('/api/owner/properties/:pid/bookings/:id/check-in', async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>
      return HttpResponse.json(deskBooking({ status: 'checked_in', roomNumber: '104' }))
    }))
    const user = userEvent.setup()
    renderModal()
    const nationality = screen.getByLabelText('Nationality') as HTMLSelectElement
    const values = Array.from(nationality.options).map((o) => o.value)
    expect(values[0]).toBe('Indian')
    expect(values).toEqual(expect.arrayContaining(['Nepal', 'United States', 'United Kingdom', 'Other']))
    expect(screen.queryByLabelText(/Country \(as on passport\)/)).toBeNull()

    await user.type(screen.getByLabelText(/^Room number/), '104')
    await user.selectOptions(screen.getByLabelText('ID type'), 'passport')
    await user.type(screen.getByLabelText('Last 4 digits of ID'), '7781')
    await user.click(screen.getByLabelText(/I have seen the original ID/))
    await user.selectOptions(nationality, 'Other')
    await user.click(screen.getByRole('button', { name: 'Check in' }))
    await expectAlert('Enter the country on the guest’s passport.')
    await user.type(screen.getByLabelText(/Country \(as on passport\)/), 'Kenya')
    await user.click(screen.getByRole('button', { name: 'Check in' }))
    await waitFor(() => expect(body).toMatchObject({ nationality: 'Kenya', guestIdType: 'passport' }))

    // A listed country is sent as is.
    body = null
    await user.selectOptions(nationality, 'Nepal')
    await user.click(screen.getByRole('button', { name: 'Check in' }))
    await waitFor(() => expect(body).toMatchObject({ nationality: 'Nepal' }))
  })

  it('does not ask for the "seen the ID" box when the hotel does not require an ID', async () => {
    let body: Record<string, unknown> | null = null
    server.use(http.post('/api/owner/properties/:pid/bookings/:id/check-in', async ({ request }) => {
      body = (await request.json()) as Record<string, unknown>
      return HttpResponse.json(deskBooking({ status: 'checked_in', roomNumber: '104' }))
    }))
    const user = userEvent.setup()
    renderModal(false)
    expect(screen.queryByLabelText(/I have seen the original ID/)).toBeNull()
    expect(screen.getByLabelText('Last 4 digits of ID (optional)')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/^Room number/), '104')
    await user.click(screen.getByRole('button', { name: 'Check in' }))
    await waitFor(() => expect(body).toMatchObject({ roomNumber: '104', idSeen: false }))
    expect(body).not.toHaveProperty('guestIdLast4')
  })
})
