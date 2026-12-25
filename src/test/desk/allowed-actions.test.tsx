import { describe, it, expect, beforeEach, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { deskBooking } from '../mocks/desk-fixtures'
import { renderWithQuery } from './render'
import { deskCan } from '@/lib/desk/allowed'
import { nextAction } from '@/lib/desk/status'
import { DeskActionsContext, type DeskActionsApi } from '@/components/desk/desk-actions-context'
import { BookingDetailPage } from '@/pages/desk/BookingDetailPage'
import { usePropertyStore } from '@/store/property.store'
import { useAuthStore } from '@/store/auth.store'
import type { PartnerProperty } from '@/types'

vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<typeof import('@tanstack/react-router')>()),
  Link: ({ children, to, className }: { children: React.ReactNode; to: string; className?: string }) => <a href={to} className={className}>{children}</a>,
}))

const MIN = 60_000
const NOW = Date.now()

describe('deskCan', () => {
  const app = deskBooking({ checkInAt: new Date(NOW + 30 * MIN).toISOString() })
  const started = deskBooking({ checkInAt: new Date(NOW - 30 * MIN).toISOString() })
  const walkIn = (agoMin: number) => deskBooking({ source: 'walk_in', status: 'checked_in', createdAt: new Date(NOW - agoMin * MIN).toISOString() })

  it('follows allowedActions when the server sends them', () => {
    const b = { ...app, allowedActions: ['note' as const] }
    expect(deskCan(b, 'note', 'OWNER', NOW)).toBe(true)
    expect(deskCan(b, 'cancel', 'OWNER', NOW)).toBe(false)
    expect(deskCan({ ...app, allowedActions: ['cancel' as const] }, 'cancel', 'STAFF', NOW, false)).toBe(true)
  })

  it('falls back to the role rules: staff never cancel, managers before check-in or 15 min after a walk-in', () => {
    expect(deskCan(app, 'cancel', 'STAFF', NOW)).toBe(false)
    expect(deskCan(app, 'cancel', 'MANAGER', NOW)).toBe(true)
    expect(deskCan(started, 'cancel', 'MANAGER', NOW)).toBe(false)
    expect(deskCan(started, 'cancel', 'OWNER', NOW)).toBe(true)
    expect(deskCan(walkIn(10), 'cancel', 'MANAGER', NOW)).toBe(true)
    expect(deskCan(walkIn(20), 'cancel', 'MANAGER', NOW)).toBe(false)
    expect(deskCan(app, 'note', 'STAFF', NOW)).toBe(true)
    expect(deskCan(app, 'extend', 'OWNER', NOW, false)).toBe(false)
  })

  it('nextAction hides an action the server does not allow', () => {
    const inHouse = deskBooking({ status: 'checked_in' })
    expect(nextAction(inHouse, NOW)?.kind).toBe('checkout')
    expect(nextAction({ ...inHouse, allowedActions: ['note'] }, NOW)).toBeNull()
    expect(nextAction({ ...inHouse, allowedActions: ['check_out'] }, NOW)?.kind).toBe('checkout')
  })
})

const noop = () => {}
const deskApiStub: DeskActionsApi = {
  openScan: noop, openWalkIn: noop, startCheckIn: noop, checkOut: noop, markNoShow: noop, reinstate: noop,
  cancelRefund: noop, addNote: noop, recordFormC: noop, extendStay: noop, collect: noop, runNext: noop, checkingOutId: null,
}
const prop = (role: PartnerProperty['role']): PartnerProperty => ({ id: 'prop-live', name: 'Sample', city: null, status: 'approved', role, submissionRef: null })

function renderDetail(over: Parameters<typeof deskBooking>[0], role: PartnerProperty['role']) {
  usePropertyStore.getState().setProperties([prop(role)])
  usePropertyStore.getState().setActive('prop-live')
  server.use(http.get('/api/owner/properties/:pid/bookings/:id', () =>
    HttpResponse.json({ ...deskBooking(over), notes: [], activity: [], extensions: [], deskPayments: [] })))
  return renderWithQuery(
    <DeskActionsContext.Provider value={deskApiStub}>
      <BookingDetailPage bookingId="bk-1" />
    </DeskActionsContext.Provider>,
  )
}

describe('BookingDetailPage permissions and hidden money', () => {
  beforeEach(() => {
    useAuthStore.getState().logout()
    usePropertyStore.getState().reset()
  })

  it('staff never see Cancel and refund (role fallback)', async () => {
    renderDetail({}, 'STAFF')
    expect(await screen.findByRole('button', { name: 'Add note' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel and refund' })).toBeNull()
  })

  it('a manager sees Cancel and refund before check-in time', async () => {
    renderDetail({ checkInAt: new Date(Date.now() + 60 * MIN).toISOString() }, 'MANAGER')
    expect(await screen.findByRole('button', { name: 'Cancel and refund' })).toBeInTheDocument()
  })

  it('only the actions in allowedActions are shown', async () => {
    renderDetail({ status: 'checked_in', roomNumber: '101', allowedActions: ['note'] }, 'OWNER')
    expect(await screen.findByRole('button', { name: 'Add note' })).toBeInTheDocument()
    for (const name of ['Check out', 'Extend stay', 'Cancel and refund']) expect(screen.queryByRole('button', { name })).toBeNull()
  })

  it('shows "—" for hidden money, the payment method, and Collect when money is due', async () => {
    renderDetail({
      status: 'checked_in', roomNumber: '101', source: 'walk_in', paymentMethod: 'hotel_upi',
      baseAmountPaise: null, gstAmountPaise: null, totalAmountPaise: null, amountDuePaise: 42000,
      allowedActions: ['check_out', 'collect', 'note', 'extend'],
    }, 'MANAGER')
    expect(await screen.findByRole('button', { name: 'Collect ₹420' })).toBeInTheDocument()
    const total = screen.getByText('Total').closest('div') as HTMLElement
    expect(total).toHaveTextContent('Total—')
    expect(screen.getByText('Room charge').closest('div')).toHaveTextContent('Room charge—')
    expect(screen.getByText('Paid by').closest('div')).toHaveTextContent('Hotel UPI')
    expect(screen.getByText('Payment').closest('div')).toHaveTextContent('Paid at the desk · Hotel UPI')
    expect(screen.queryByText('₹0')).toBeNull()
  })
})
