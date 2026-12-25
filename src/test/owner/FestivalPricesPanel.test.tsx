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

  it('adds the owner’s own dates with a preview, and blocks more than 50% above normal', async () => {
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
    const pct = within(form).getByLabelText(/Percent/)
    await user.clear(pct)
    await user.type(pct, '60')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('at most 50% above normal')
    expect(sent).toBeNull()

    await user.clear(pct)
    await user.type(pct, '15')
    expect(within(form).getByTestId('festival-preview')).toHaveTextContent('AC room: ₹200 → ₹230 an hour · ₹1,000 → ₹1,150 a day')
    await user.click(within(form).getByRole('button', { name: 'Add festival price' }))
    await waitFor(() => expect(sent).toMatchObject({ name: 'Wedding season', startsOn: '2027-11-20', endsOn: '2027-11-22', mode: 'percent', percent: 15, roomTypeId: null }))
  })

  it('allows fixed prices only for one room type', async () => {
    const user = userEvent.setup()
    renderWithQuery(<FestivalPricesPanel propertyId="prop-1" />)
    await user.click(await screen.findByRole('button', { name: 'Add your own dates' }))
    const form = screen.getByRole('form', { name: 'Add festival price' })
    expect(within(form).getByRole('option', { name: 'Set new prices (one room type)' })).toBeDisabled()
    await user.selectOptions(within(form).getByLabelText('Rooms'), 'rt-1')
    expect(within(form).getByRole('option', { name: 'Set new prices (one room type)' })).not.toBeDisabled()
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
