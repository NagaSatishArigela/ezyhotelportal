import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HotelGstToggle } from '@/pages/super-admin/HotelGstToggle'
import { superAdminApi } from '@/lib/api/superAdminApi'

vi.mock('@/lib/api/superAdminApi', () => ({ superAdminApi: { setHotelGst: vi.fn() } }))
const setHotelGst = vi.mocked(superAdminApi.setHotelGst)

function renderToggle(gstRegistered: boolean) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <HotelGstToggle hotel={{ id: 'h1', name: 'Sea View', gstRegistered }} />
    </QueryClientProvider>,
  )
}

describe('hotel GST registration (super admin)', () => {
  beforeEach(() => setHotelGst.mockReset())

  it('shows who pays and asks before changing it', async () => {
    setHotelGst.mockResolvedValue({ id: 'h1', gstRegistered: true })
    renderToggle(false)
    expect(screen.getByText('Not registered (EzyHotels pays)')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('gst-toggle-h1'))
    expect(setHotelGst).not.toHaveBeenCalled()
    await userEvent.click(screen.getByTestId('gst-confirm-h1'))
    expect(setHotelGst).toHaveBeenCalledWith('h1', true)
  })

  it('can be cancelled', async () => {
    renderToggle(true)
    expect(screen.getByText('Registered')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('gst-toggle-h1'))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(setHotelGst).not.toHaveBeenCalled()
    expect(screen.getByTestId('gst-toggle-h1')).toBeInTheDocument()
  })
})
