import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { CappedPricePreview } from '@/components/owner/CappedPricePreview'
import { server } from '../mocks/server'
import { renderWithQuery } from './render'

describe('CappedPricePreview', () => {
  it('shows the server quotes for 3 h / 6 h / 12 h / 24 h with the full-day cap', async () => {
    let body: { hourlyRatePaise?: number; fulldayRatePaise?: number; hours?: number[] } | null = null
    server.use(
      http.post('/api/pricing/preview', async ({ request }) => {
        body = await request.json() as typeof body
        const q = (hours: number, basePaise: number, capApplied: boolean) => ({
          hours, fullDays: hours >= 24 ? 1 : 0, extraHours: hours % 24, basePaise, capApplied,
          label: hours >= 24 ? 'fullday' : 'hourly', gstRatePct: 5, gstPaise: Math.round(basePaise * 0.05),
          totalPaise: Math.round(basePaise * 1.05), commissionPct: 15, commissionPaise: Math.round(basePaise * 0.15),
          ownerEarningsPaise: Math.round(basePaise * 0.85), capFromHours: 8,
        })
        return HttpResponse.json({
          errors: [],
          capFromHours: 8,
          quotes: [q(3, 90000, false), q(6, 180000, false), q(12, 240000, true), q(24, 240000, false)],
        })
      }),
    )

    renderWithQuery(<CappedPricePreview hourlyRupees={300} fulldayRupees={2400} minBookingHours={3} valid />)

    const row12 = await screen.findByTestId('price-preview-row-12', {}, { timeout: 3000 })
    expect(body).toEqual({ hourlyRatePaise: 30000, fulldayRatePaise: 240000, hours: [3, 6, 12, 24], minBookingHours: 3 })

    // 12 h × ₹300 = ₹3,600 is capped at the ₹2,400 full-day price.
    expect(within(row12).getByText('₹2,400')).toBeInTheDocument()
    expect(within(row12).getByText('full-day price')).toBeInTheDocument()
    expect(within(row12).getByText('₹2,520')).toBeInTheDocument() // guest pays incl. 5% GST
    expect(within(row12).getByText('₹2,040')).toBeInTheDocument() // owner after 15% commission

    const row3 = screen.getByTestId('price-preview-row-3')
    expect(within(row3).getByText('3 h')).toBeInTheDocument()
    expect(within(row3).getByText('₹900')).toBeInTheDocument()
    expect(within(row3).queryByText('full-day price')).not.toBeInTheDocument()
    expect(within(screen.getByTestId('price-preview-row-24')).getByText('1 day')).toBeInTheDocument()

    expect(screen.getByTestId('price-preview-cap')).toHaveTextContent('Stays of 8 hours or more cost the full-day price.')
  })

  it('sends no request while the prices fail the live checks', async () => {
    let calls = 0
    server.use(http.post('/api/pricing/preview', () => { calls += 1; return HttpResponse.json({ errors: [], capFromHours: null, quotes: [] }) }))

    renderWithQuery(<CappedPricePreview hourlyRupees={50} fulldayRupees={100} valid={false} />)

    expect(screen.getByText('Fix the prices above to see what each stay costs.')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 600))
    expect(calls).toBe(0)
  })

  it('lists rule errors the server returns instead of a table', async () => {
    server.use(http.post('/api/pricing/preview', () => HttpResponse.json({
      errors: ['Full-day price must be at least 4× the hourly rate (₹1,200 or more).'], capFromHours: null, quotes: [],
    })))

    renderWithQuery(<CappedPricePreview hourlyRupees={300} fulldayRupees={1300} valid />)

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('at least 4× the hourly rate'), { timeout: 3000 })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
