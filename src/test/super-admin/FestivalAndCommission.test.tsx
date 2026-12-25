import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { FestivalDatesPanel } from '@/pages/super-admin/FestivalDatesPanel'
import { HotelCommissionEditor } from '@/pages/super-admin/HotelCommissionEditor'
import { server } from '../mocks/server'
import { renderWithQuery } from '../owner/render'

const diwali = { id: 'f-1', key: 'diwali-2027', name: 'Diwali 2027', startsOn: '2027-10-27', endsOn: '2027-10-31', isActive: true }

describe('Super admin festival dates', () => {
  it('lists festivals, adds one, hides one and removes one', async () => {
    let list = [diwali]
    const calls: string[] = []
    server.use(
      http.get('/api/super-admin/festival-dates', () => HttpResponse.json(list)),
      http.post('/api/super-admin/festival-dates', async ({ request }) => {
        const body = await request.json() as Record<string, string>
        calls.push(`add ${body.name} ${body.startsOn} ${body.endsOn}`)
        list = [...list, { id: 'f-2', key: 'bonalu-2027', isActive: true, ...body } as typeof diwali]
        return HttpResponse.json(list[1], { status: 201 })
      }),
      http.patch('/api/super-admin/festival-dates/:id', async ({ params, request }) => {
        const body = await request.json() as Record<string, unknown>
        calls.push(`edit ${params.id} ${JSON.stringify(body)}`)
        list = list.map((f) => (f.id === params.id ? { ...f, ...body } : f))
        return HttpResponse.json(list.find((f) => f.id === params.id))
      }),
      http.delete('/api/super-admin/festival-dates/:id', ({ params }) => {
        calls.push(`remove ${params.id}`)
        list = list.filter((f) => f.id !== params.id)
        return HttpResponse.json({ deleted: true })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<FestivalDatesPanel />)

    const row = await screen.findByRole('listitem', { name: 'Diwali 2027' })
    expect(within(row).getByText('Oct 27 to 31, 2027')).toBeInTheDocument()

    const form = screen.getByRole('form', { name: 'Add festival' })
    await user.click(within(form).getByRole('button', { name: 'Add festival' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Give the festival a name.')
    await user.type(within(form).getByLabelText('Festival'), 'Bonalu 2027')
    await user.type(within(form).getByLabelText('First day'), '2027-07-11')
    await user.type(within(form).getByLabelText('Last day'), '2027-07-12')
    await user.click(within(form).getByRole('button', { name: 'Add festival' }))
    expect(await screen.findByRole('listitem', { name: 'Bonalu 2027' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide Diwali 2027' }))
    expect(await screen.findByText('Hidden from hotels')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Bonalu 2027' }))
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Bonalu 2027' })).not.toBeInTheDocument())
    expect(calls).toEqual(['add Bonalu 2027 2027-07-11 2027-07-12', 'edit f-1 {"isActive":false}', 'remove f-2'])
  })
})

describe("Super admin hotel commission", () => {
  it("sets a hotel's own rate, checks it, and goes back to the platform rate", async () => {
    const sent: unknown[] = []
    server.use(http.patch('/api/super-admin/properties/:id/commission', async ({ request }) => {
      const body = await request.json() as { commissionPct: number | null }
      sent.push(body.commissionPct)
      return HttpResponse.json({ id: 'p-1', commissionPct: body.commissionPct })
    }))
    const close = vi.fn()
    const user = userEvent.setup()
    renderWithQuery(<HotelCommissionEditor hotel={{ id: 'p-1', name: 'QA Residency', commissionPct: null }} close={close} />)

    const input = screen.getByLabelText('Commission for QA Residency (%)')
    await user.type(input, '35')
    await user.click(screen.getByRole('button', { name: 'Save rate' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a rate from 0 to 30%')
    expect(sent).toEqual([])

    await user.clear(input)
    await user.type(input, '8.5')
    await user.click(screen.getByRole('button', { name: 'Save rate' }))
    await waitFor(() => expect(sent).toEqual([8.5]))
    expect(close).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Use platform rate' }))
    await waitFor(() => expect(sent).toEqual([8.5, null]))
  })
})
