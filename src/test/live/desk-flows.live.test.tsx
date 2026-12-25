import { describe, it, expect, beforeAll } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signIn, visit, waitForNetwork, liveState, failures, type LiveState } from './harness'
import { a11yProblems } from './a11y'
import { server, serverToken, paidAppBooking, backdateCheckIn, type GuestBooking } from './server'

// Desk flows as the property MANAGER, driven through the real UI against the
// live server. Every flow re-reads the booking from the server to check it.

let st: LiveState
let mgr: string
const user = userEvent.setup()
// Room numbers stay taken while guests are in house, so each run uses fresh ones.
const base = 1000 + (Math.floor(Date.now() / 1000) % 8000)
const ROOM = { scan: String(base), foreign: String(base + 1), walkIn: String(base + 2) }

async function detail(id: string) {
  return server<{ status: string; roomNumber: string | null; formCStatus: string; formCRef: string | null; notes: unknown[]; extensions: unknown[]; source: string }>(
    'GET', `/owner/properties/${st.mainPropertyId}/bookings/${id}`, undefined, mgr)
}

function dialog() {
  const el = screen.getByRole('dialog')
  // Every desk dialog must have named controls and buttons.
  expect(a11yProblems(el)).toEqual([])
  return within(el)
}

/** Fill the check-in form that is open and submit it. */
async function fillCheckIn(room: string, opts: { foreignCountry?: string } = {}) {
  const d = dialog()
  await user.clear(d.getByLabelText(/Room number/))
  await user.type(d.getByLabelText(/Room number/), room)
  if (opts.foreignCountry) {
    await user.selectOptions(d.getByLabelText('ID type'), 'passport')
    // Listed countries are picked; anything else goes through "Other country".
    const nationality = d.getByLabelText('Nationality') as HTMLSelectElement
    if (Array.from(nationality.options).some((o) => o.value === opts.foreignCountry)) {
      await user.selectOptions(nationality, opts.foreignCountry)
    } else {
      await user.selectOptions(nationality, 'Other')
      await user.type(d.getByLabelText('Country (as on passport)'), opts.foreignCountry)
    }
  }
  await user.type(d.getByLabelText(/^Last 4 digits of ID/), '4321')
  const seen = d.queryByLabelText(/I have seen the original ID/)
  if (seen) await user.click(seen)
  await user.click(d.getByRole('button', { name: 'Check in' }))
}

describe('desk flows (manager, live)', () => {
  let a: GuestBooking
  let late: GuestBooking

  beforeAll(async () => {
    st = liveState()
    mgr = await serverToken('qa.manager@ezyhotels.test', 'Manager@123!')
    a = await paidAppBooking(st.mainPropertyId, st.roomTypes.ac, { name: 'Flow Scan Guest', hours: 3 })
    // App check-in opens shortly before the slot; start it 5 minutes ago so the run doesn't depend on the clock.
    backdateCheckIn(a.id, 5)
    late = await paidAppBooking(st.mainPropertyId, st.roomTypes.nonac, { name: 'Flow Late Guest', hours: 3, leadMin: 0 })
    backdateCheckIn(late.id, 45)
    await signIn('manager')
  })

  it('scan QR → check-in modal → checked in', async () => {
    const v = await visit('/owner/today')
    await user.click(screen.getAllByRole('button', { name: /Scan QR to check in/ })[0])
    await user.type(dialog().getByLabelText('QR code'), a.qrCode)
    await user.click(dialog().getByRole('button', { name: 'Check QR' }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: /Check in Flow Scan Guest/ })).toBeInTheDocument())
    await fillCheckIn(ROOM.scan)
    await waitForNetwork()
    expect(failures).toEqual([])
    const b = await detail(a.id)
    expect(b.status).toBe('checked_in')
    expect(b.roomNumber).toBe(ROOM.scan)
    v.view.unmount()
  })

  it('booking detail: extend, add note, early check-out', async () => {
    const v = await visit(`/owner/bookings/${a.id}`)
    await user.click(await screen.findByRole('button', { name: 'Extend stay' }))
    const confirm = await waitFor(() => dialog().getByRole('button', { name: /Extend · collect ₹/ }))
    await user.click(confirm)
    await waitForNetwork()
    expect((await detail(a.id)).extensions).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Add note' }))
    await user.type(dialog().getByLabelText('What happened'), 'Asked for an extra pillow')
    await user.click(dialog().getByRole('button', { name: 'Save note' }))
    await waitForNetwork()
    expect((await detail(a.id)).notes).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Check out' }))
    await user.click(await waitFor(() => dialog().getByRole('button', { name: 'Check out now' })))
    await waitForNetwork()
    expect(failures).toEqual([])
    expect((await detail(a.id)).status).toBe('completed')
    v.view.unmount()
  })

  it('no-show after the grace time, then reinstate', async () => {
    const v = await visit(`/owner/bookings/${late.id}`)
    await user.click(await screen.findByRole('button', { name: 'Mark as no-show' }))
    await user.click(dialog().getByRole('button', { name: /no-show/i }))
    await waitForNetwork()
    expect((await detail(late.id)).status).toBe('no_show')

    await user.click(await screen.findByRole('button', { name: 'Reinstate' }))
    await user.type(dialog().getByLabelText(/Reason/), 'Guest arrived late')
    await user.click(dialog().getByRole('button', { name: /Reinstate/ }))
    await waitForNetwork()
    expect(failures).toEqual([])
    expect((await detail(late.id)).status).toBe('confirmed')
    v.view.unmount()
  })

  it('foreign guest: check-in from the list, then Form C', async () => {
    const v = await visit(`/owner/bookings/${late.id}`)
    await user.click(await screen.findByRole('button', { name: 'Check in' }))
    await fillCheckIn(ROOM.foreign, { foreignCountry: 'Germany' })
    await waitForNetwork()
    expect((await detail(late.id)).formCStatus).toBe('pending')

    await user.click(await screen.findByRole('button', { name: 'Record Form C' }))
    await user.type(dialog().getByLabelText('Form C reference number'), 'FRRO-2026-778')
    await user.click(dialog().getByRole('button', { name: 'Save' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    const b = await detail(late.id)
    expect(b.formCStatus).toBe('filed')
    expect(b.formCRef).toBe('FRRO-2026-778')
    v.view.unmount()
  })

  it('walk-in checks the guest straight in', async () => {
    const v = await visit('/owner/today')
    await user.click(screen.getAllByRole('button', { name: /Walk-in/ })[0])
    const d = dialog()
    const radios = await waitFor(() => {
      const enabled = d.getAllByRole('radio').filter((r) => !(r as HTMLInputElement).disabled && (r as HTMLInputElement).name !== 'desk-payment-method')
      expect(enabled.length).toBeGreaterThan(0)
      return enabled
    })
    await user.click(radios[0])
    await user.type(d.getByLabelText('Guest name'), 'Desk Walk In')
    await user.type(d.getByLabelText('Mobile number'), '9876512345')
    await user.type(d.getByLabelText(/Room number/), ROOM.walkIn)
    await user.type(d.getByLabelText(/^Last 4 digits of ID/), '5678')
    const seen = d.queryByLabelText(/I have seen the original ID/)
    if (seen) await user.click(seen)
    await user.click(d.getByLabelText('Hotel UPI'))
    await user.click(d.getByRole('button', { name: /Check in · collect ₹/ }))
    await waitForNetwork()
    expect(failures).toEqual([])
    const found = await server<{ id: string; source: string; status: string; roomNumber: string }[]>(
      'GET', `/owner/properties/${st.mainPropertyId}/desk/search?q=Desk%20Walk%20In`, undefined, mgr)
    expect(found.some((b) => b.source === 'walk_in' && b.status === 'checked_in' && b.roomNumber === ROOM.walkIn)).toBe(true)
    v.view.unmount()
  })

  it('cancel and refund an upcoming booking', async () => {
    const c = await paidAppBooking(st.mainPropertyId, st.roomTypes.dorm, { name: 'Flow Cancel Guest', hours: 2, leadMin: 240 })
    const v = await visit(`/owner/bookings/${c.id}`)
    await user.click(await screen.findByRole('button', { name: 'Cancel and refund' }))
    await user.type(dialog().getByLabelText(/Reason/), 'Guest asked to cancel')
    await user.click(dialog().getByRole('button', { name: 'Cancel and refund' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    expect((await detail(c.id)).status).toBe('cancelled')
    v.view.unmount()
  })
})
