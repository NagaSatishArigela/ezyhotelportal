import { describe, it, expect, beforeAll } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signIn, visit, waitForNetwork, liveState, failures, switchProperty, type LiveState } from './harness'
import { server, serverToken } from './server'
import { addDays, istDateString } from '@/lib/ist'

// Shift handover (manager writes, owner acknowledges) and closing a day.

let st: LiveState
const user = userEvent.setup()

describe('shift flows (live)', () => {
  beforeAll(() => { st = liveState() })

  it('manager saves a handover; the owner acknowledges it', async () => {
    const note = `Room 7 AC is noisy · ${Date.now()}`
    await signIn('manager')
    const m = await visit('/owner/handover')
    await user.type(screen.getByLabelText('Note for the next shift'), note)
    await user.click(screen.getByRole('button', { name: 'Save handover' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    m.view.unmount()

    await signIn('owner')
    switchProperty(st.mainPropertyId)
    const o = await visit('/owner/handover')
    const last = screen.getByRole('region', { name: 'From the last shift' })
    expect(within(last).getByText(note)).toBeInTheDocument()
    await user.click(within(last).getByRole('button', { name: 'Acknowledge' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    const owner = await serverToken('owner@ezyhotels.com', (process.env.SEED_OWNER_PASSWORD ?? ''))
    const h = await server<{ latest: { text: string; acknowledgedAt: string | null } }>('GET', `/owner/properties/${st.mainPropertyId}/desk/handover`, undefined, owner)
    expect(h.latest.text).toBe(note)
    expect(h.latest.acknowledgedAt).not.toBeNull()
    o.view.unmount()
  })

  it('closes yesterday from the day report, and refuses older days', async () => {
    const owner = await serverToken('owner@ezyhotels.com', (process.env.SEED_OWNER_PASSWORD ?? ''))
    const date = addDays(istDateString(), -1)
    const before = await server<{ closed: boolean }>('GET', `/owner/properties/${st.mainPropertyId}/desk/day-close?date=${date}`, undefined, owner)
    await signIn('owner')
    switchProperty(st.mainPropertyId)
    const v = await visit('/owner/day-close')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: date } })
    await waitForNetwork()
    if (!before.closed) {
      await user.click(screen.getByRole('button', { name: /Close the day/ }))
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close day' }))
      await waitForNetwork()
    }
    expect(failures).toEqual([])
    const after = await server<{ closed: boolean }>('GET', `/owner/properties/${st.mainPropertyId}/desk/day-close?date=${date}`, undefined, owner)
    expect(after.closed).toBe(true)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: addDays(istDateString(), -30) } })
    await waitForNetwork()
    expect(screen.queryByRole('button', { name: /Close the day/ })).toBeNull()
    // Either earlier QA runs closed that day, or the page says it can't be closed.
    expect(screen.queryByText(/Only today and yesterday can be closed/) ?? screen.queryByText(/✓ Closed/)).not.toBeNull()
    v.view.unmount()
  })
})
