import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { AdminExtendForm } from '@/pages/admin/AdminExtendForm'
import { renderWithQuery } from '../desk/render'

const quote = (hours: number, max = 4) => ({
  hoursAdded: hours, newTotalHours: 3 + hours, amountPaise: hours * 40000, gstRatePct: 5, gstPaise: hours * 2000,
  totalPaise: hours * 42000, commissionPaise: hours * 4800, capApplied: false, maxHoursAvailable: max,
})

function renderForm() {
  const onSuccess = vi.fn()
  const onClose = vi.fn()
  renderWithQuery(<AdminExtendForm booking={{ id: 'bk-1', bookingRef: 'EZ-1', durationHours: 3 }} onClose={onClose} onSuccess={onSuccess} />)
  return { onSuccess, onClose }
}

describe('AdminExtendForm', () => {
  it('shows the server quote, has no price field and limits hours to what is free', async () => {
    server.use(http.post('/api/admin/bookings/:id/extend/quote', async ({ request }) => {
      const { hours } = (await request.json()) as { hours: number }
      return HttpResponse.json(quote(hours))
    }))
    renderForm()
    await waitFor(() => expect(screen.getByTestId('admin-extend-quote')).toHaveTextContent('Guest pays₹420'))
    expect(screen.getByTestId('admin-extend-quote')).toHaveTextContent('4 hours') // new length 3 + 1
    expect(screen.queryByRole('spinbutton')).toBeNull()
    expect(screen.queryByLabelText(/amount|price/i)).toBeNull()
    const select = screen.getByLabelText('Extra time') as HTMLSelectElement
    await waitFor(() => expect(Array.from(select.options).map((o) => o.value)).toEqual(['1', '2', '3', '4']))
  })

  it('requires a reason and sends hours + reasonText only', async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post('/api/admin/bookings/:id/extend/quote', async ({ request }) => {
        const { hours } = (await request.json()) as { hours: number }
        return HttpResponse.json(quote(hours))
      }),
      http.post('/api/admin/bookings/:id/extend', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ id: 'bk-1' })
      }),
    )
    const user = userEvent.setup()
    const { onSuccess } = renderForm()
    await screen.findByRole('button', { name: 'Extend · ₹420' })
    await user.selectOptions(screen.getByLabelText('Extra time'), '2')
    await screen.findByRole('button', { name: 'Extend · ₹840' })
    await user.click(screen.getByRole('button', { name: 'Extend · ₹840' }))
    expect(await screen.findByText(/at least 5 characters/)).toBeInTheDocument()
    expect(body).toBeNull()
    await user.type(screen.getByLabelText('Reason (required)'), 'Guest asked at desk')
    await user.click(screen.getByRole('button', { name: 'Extend · ₹840' }))
    await waitFor(() => expect(body).toEqual({ hours: 2, reasonText: 'Guest asked at desk' }))
    expect(onSuccess).toHaveBeenCalled()
  })

  it('shows the server message when the quote is refused', async () => {
    server.use(http.post('/api/admin/bookings/:id/extend/quote', () =>
      HttpResponse.json({ success: false, statusCode: 409, error: 'The room is booked right after this stay.' }, { status: 409 })))
    renderForm()
    expect(await screen.findByRole('alert')).toHaveTextContent('The room is booked right after this stay.')
    expect(screen.getByRole('button', { name: 'Extend booking' })).toBeDisabled()
  })
})
