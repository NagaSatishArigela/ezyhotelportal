import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { FestivalPricesPanel } from '@/pages/owner/portal/FestivalPricesPanel'
import { festivalPricesFixture } from '../mocks/owner-handlers'
import { server } from '../mocks/server'
import { renderWithQuery } from './render'

const diwaliRule = {
  id: 'rule-1', name: 'Diwali 2027', roomTypeId: null, roomTypeName: null, startsOn: '2027-10-27', endsOn: '2027-10-31',
  mode: 'percent', percent: 20, hourlyRatePaise: null, fulldayRatePaise: null, isActive: true, presetKey: 'diwali-2027',
  prices: [{ roomTypeId: 'rt-1', name: 'AC room', normal: { hourlyRatePaise: 20_000, fulldayRatePaise: 100_000 }, festival: { hourlyRatePaise: 24_000, fulldayRatePaise: 120_000 } }],
}

describe('Festival prices panel', () => {
  it('lists ready-made festivals and switches one on', async () => {
    let put: string | null = null
    server.use(
      http.put('/api/owner/properties/:pid/price-rules/presets/:key', ({ params }) => {
        put = params.key as string
        return HttpResponse.json(diwaliRule)
      }),
      http.get('/api/owner/properties/:pid/price-rules', () => HttpResponse.json(put
        ? { ...festivalPricesFixture, rules: [diwaliRule], presets: festivalPricesFixture.presets.map((p) => p.key === put ? { ...p, enabled: true, ruleId: 'rule-1' } : p) }
        : festivalPricesFixture)),
    )
    const user = userEvent.setup()
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)

    const diwali = await screen.findByLabelText(/Diwali 2027/)
    expect(screen.getByText('Oct 27 to 31, 2027')).toBeInTheDocument()
    expect(screen.getByText(/None yet/)).toBeInTheDocument()
    await user.click(diwali)
    // The tick holds while it saves, and the new rule appears once saved.
    expect(diwali).toBeChecked()
    await waitFor(() => expect(put).toBe('diwali-2027'))
    expect(await screen.findByRole('listitem', { name: 'Diwali 2027' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Diwali 2027/ })).toBeChecked()
  })

  it('shows each rule with normal and festival prices', async () => {
    server.use(http.get('/api/owner/properties/:pid/price-rules', () => HttpResponse.json({ ...festivalPricesFixture, rules: [diwaliRule] })))
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)
    const row = await screen.findByRole('listitem', { name: 'Diwali 2027' })
    expect(within(row).getByText(/Every room type · 20% above normal/)).toBeInTheDocument()
    expect(within(row).getByText('AC room: ₹200 → ₹240 an hour · ₹1,000 → ₹1,200 a day')).toBeInTheDocument()
  })

  it("adds the owner's own dates with a ready-made increase and a preview", async () => {
    let sent: Record<string, unknown> | null = null
    server.use(http.post('/api/owner/properties/:pid/price-rules', async ({ request }) => {
      sent = await request.json() as Record<string, unknown>
      return HttpResponse.json({ ...diwaliRule, id: 'rule-2', name: 'Wedding season' }, { status: 201 })
    }))
    const user = userEvent.setup()
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)

    await user.click(await screen.findByRole('button', { name: 'Add your own dates' }))
    const form = screen.getByRole('form', { name: 'Add festival price' })
    await user.type(within(form).getByLabelText('Name'), 'Wedding season')
    await user.type(within(form).getByLabelText('First day'), '2027-11-20')
    await user.type(within(form).getByLabelText('Last day'), '2027-11-22')
    // The super admin's ready-made increases, the smallest picked first.
    expect(within(form).getByRole('radio', { name: '10% more' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(form).getByRole('radio', { name: '30% more' }))
    expect(within(form).getByTestId('festival-preview')).toHaveTextContent('AC room: ₹200 → ₹260 an hour · ₹1,000 → ₹1,300 a day')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    await waitFor(() => expect(sent).toMatchObject({ name: 'Wedding season', startsOn: '2027-11-20', endsOn: '2027-11-22', mode: 'percent', percent: 30, roomTypeId: null }))
  })

  it("lets the owner set their own price for one room type, within the super admin's limit", async () => {
    let sent: Record<string, unknown> | null = null
    server.use(
      http.get('/api/owner/properties/:pid/price-rules', () => HttpResponse.json({ ...festivalPricesFixture, maxRaisePct: 30 })),
      http.post('/api/owner/properties/:pid/price-rules', async ({ request }) => {
        sent = await request.json() as Record<string, unknown>
        return HttpResponse.json({ ...diwaliRule, id: 'rule-3' }, { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)
    await user.click(await screen.findByRole('button', { name: 'Add your own dates' }))
    const form = screen.getByRole('form', { name: 'Add festival price' })
    expect(within(form).getByRole('radio', { name: 'My own price' })).toBeDisabled()
    await user.selectOptions(within(form).getByLabelText('Rooms'), 'rt-1')
    await user.click(within(form).getByRole('radio', { name: 'My own price' }))
    expect(within(form).getByText('Your own price can be at most 30% above normal.')).toBeInTheDocument()
    await user.type(within(form).getByLabelText('Name'), 'Suite week')
    await user.type(within(form).getByLabelText('First day'), '2027-12-01')
    await user.type(within(form).getByLabelText('Last day'), '2027-12-03')
    const hourly = within(form).getByLabelText('Festival price per hour (₹)')
    await user.type(hourly, '261')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('at most 30% above normal')
    await user.clear(hourly)
    await user.type(hourly, '250')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    await waitFor(() => expect(sent).toMatchObject({ roomTypeId: 'rt-1', mode: 'fixed', percent: null, hourlyRatePaise: 25_000, fulldayRatePaise: null }))
  })

  it('shows the server’s reason when it refuses', async () => {
    server.use(http.post('/api/owner/properties/:pid/price-rules', () =>
      HttpResponse.json({ message: 'These dates overlap "Diwali 2027", which already sets prices for every room type.' }, { status: 409 })))
    const user = userEvent.setup()
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)
    await user.click(await screen.findByRole('button', { name: 'Add your own dates' }))
    const form = screen.getByRole('form', { name: 'Add festival price' })
    await user.type(within(form).getByLabelText('Name'), 'Clash')
    await user.type(within(form).getByLabelText('First day'), '2027-10-28')
    await user.type(within(form).getByLabelText('Last day'), '2027-10-29')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    expect(await screen.findByText(/overlap "Diwali 2027"/)).toBeInTheDocument()
  })

  it('hides the controls for a manager', async () => {
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" readOnly />)
    expect(await screen.findByText('Only the owner can change festival prices.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add your own dates' })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Diwali 2027/)).toBeDisabled()
  })
})
