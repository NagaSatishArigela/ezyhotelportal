import { describe, it, expect, beforeAll } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signIn, visit, waitForNetwork, liveState, failures, requests, switchProperty, mainText, type LiveState } from './harness'
import { server, serverToken } from './server'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'

// Owner flows through the real UI against the live server.

let st: LiveState
let owner: string
const user = userEvent.setup()

interface Room { id: string; type: string; hourlyRatePaise: number; fulldayRatePaise: number }
const rooms = () => server<Room[]>('GET', `/properties/${st.mainPropertyId}/rooms`, undefined, owner)
const settings = () => server<{ cleaningBufferMinutes: number; minBookingHours: number | null; nightDesk: boolean }>(
  'GET', `/properties/${st.mainPropertyId}/settings`, undefined, owner)

describe('owner flows (live)', () => {
  beforeAll(async () => {
    st = liveState()
    owner = await serverToken('owner@ezyhotels.com', (process.env.SEED_OWNER_PASSWORD ?? ''))
    await signIn('owner')
    switchProperty(st.mainPropertyId)
  })

  it('rooms & pricing: preview the capped prices and save', async () => {
    const before = (await rooms()).find((r) => r.type === 'ac') as Room
    const v = await visit('/owner/rooms')
    await user.click(screen.getByRole('button', { name: 'Edit AC rooms and prices' }))
    const hourly = screen.getByLabelText('Hourly rate (₹)')
    await user.clear(hourly)
    await user.type(hourly, '450')
    // Server-quoted preview (debounced POST /pricing/preview)
    await waitFor(() => expect(requests.some((r) => r.url === '/pricing/preview' && (r.body as { hourlyRatePaise?: number }).hourlyRatePaise === 45000)).toBe(true), { timeout: 5000 })
    await waitForNetwork()
    const table = screen.getByRole('table', { name: /Prices for 3, 6, 12 and 24 hour stays/ })
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1)
    expect(within(table).getByText('₹1,350')).toBeInTheDocument() // 3 h × ₹450, under the ₹2,400 cap
    await user.click(screen.getByRole('button', { name: 'Save AC' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    expect((await rooms()).find((r) => r.type === 'ac')?.hourlyRatePaise).toBe(45000)
    await server('PATCH', `/properties/${st.mainPropertyId}/rooms/${before.id}`, { hourlyRate: before.hourlyRatePaise / 100 }, owner)
    v.view.unmount()
  })

  it('settings: change minimum stay and cleaning time, save', async () => {
    const before = await settings()
    const v = await visit('/owner/settings')
    for (const h of ['1', '3', '2']) {
      await user.selectOptions(screen.getByLabelText('Minimum stay'), h)
      await user.selectOptions(screen.getByLabelText('Cleaning time between stays'), '15')
      await user.click(screen.getByRole('button', { name: 'Save settings' }))
      await waitForNetwork()
      expect(failures).toEqual([])
      const s = await settings()
      expect(Number(s.minBookingHours)).toBe(Number(h))
      expect(s.cleaningBufferMinutes).toBe(15)
    }
    await server('PATCH', `/properties/${st.mainPropertyId}/settings`, { cleaningBufferMinutes: before.cleaningBufferMinutes }, owner)
    v.view.unmount()
  })

  it('team: invite a manager and see the one-time code', async () => {
    const v = await visit('/owner/team')
    await user.click(screen.getByRole('button', { name: /Invite a manager/ }))
    const form = screen.getByRole('form', { name: 'Invite a manager' })
    await user.type(within(form).getByLabelText('Name'), 'Night Manager')
    await user.type(within(form).getByLabelText('Mobile number'), '9811100099')
    await user.click(within(form).getByRole('button', { name: 'Create invite code' }))
    const code = await screen.findByTestId('invite-code')
    expect(code.textContent?.trim()).toMatch(/^[A-Z0-9]{8}$/)
    expect(failures).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Done' }))
    // Clean up: revoke the invite we just made.
    const team = await server<{ invites: { id: string; phone: string; status: string }[] }>('GET', `/owner/properties/${st.mainPropertyId}/team`, undefined, owner)
    for (const i of team.invites.filter((x) => x.phone === '9811100099' && x.status === 'pending')) {
      await server('DELETE', `/owner/properties/${st.mainPropertyId}/team/invites/${i.id}`, undefined, owner)
    }
    v.view.unmount()
  })

  it('property switcher lists every property and switches', async () => {
    const v = await visit('/owner/today')
    const trigger = screen.getAllByLabelText(/Switch property. Current: QA Residency Vizag/)[0]
    // Keyboard: the switcher must open with Enter (and it is much faster than a pointer in jsdom).
    trigger.focus()
    await user.keyboard('{Enter}')
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('QA Annex Vizag')).toBeInTheDocument()
    expect(within(menu).getByText('QA New Wing Draft')).toBeInTheDocument()
    await user.click(within(menu).getByText('QA Annex Vizag'))
    await waitForNetwork()
    expect(usePropertyStore.getState().activePropertyId).toBe(st.annexPropertyId)
    expect(screen.getAllByLabelText(/Switch property. Current: QA Annex Vizag/).length).toBeGreaterThan(0)
    expect(failures).toEqual([])
    v.view.unmount()
    switchProperty(st.mainPropertyId)
  })

  it('a property in setup opens the onboarding wizard; minimum stay offers 1, 2 and 3 hours', async () => {
    switchProperty(st.draftPropertyId)
    expect(useAuthStore.getState().user?.onboardingStatus).not.toBe('approved')
    const v = await visit('/owner/today')
    expect(v.path()).toMatch(/^\/owner\/(onboarding\/step\d|status)/)
    v.view.unmount()
    const s2 = await visit('/owner/onboarding/step2')
    const select = await screen.findByLabelText('Minimum stay')
    expect([...(select as HTMLSelectElement).options].map((o) => o.value)).toEqual(['1', '2', '3'])
    await user.selectOptions(select, '1')
    expect((select as HTMLSelectElement).value).toBe('1')
    expect(failures).toEqual([])
    s2.view.unmount()
    switchProperty(st.mainPropertyId)
  })

  it('add a property starts a new draft at step 1', async () => {
    const before = await server<unknown[]>('GET', '/me/properties', undefined, owner)
    const v = await visit('/owner/properties')
    await user.click(screen.getByRole('button', { name: /Add a property/ }))
    await waitFor(() => expect(v.path()).toBe('/owner/onboarding/step1'))
    await waitForNetwork()
    expect(failures).toEqual([])
    const after = await server<unknown[]>('GET', '/me/properties', undefined, owner)
    expect(after.length).toBe(before.length + 1)
    expect(mainText()).toMatch(/Step 1 of 7/)
    v.view.unmount()
    switchProperty(st.mainPropertyId)
  })

  it('availability: mark dorm beds out of order, then back', async () => {
    const dorm = st.roomTypes.dorm
    const oo = async () => (await rooms()).find((r) => r.id === dorm) as Room & { outOfOrderCount: number; outOfOrderReason: string | null }
    const v = await visit('/owner/availability')
    for (const [count, reason] of [['2', 'AC repair'], ['0', '']] as const) {
      await user.click(screen.getByRole('button', { name: 'Out of order: Dorm bed' }))
      const d = within(screen.getByRole('dialog'))
      const n = d.getByLabelText(/How many rooms are out of order/)
      await user.clear(n)
      await user.type(n, count)
      if (reason) await user.type(d.getByLabelText('Reason'), reason)
      await user.click(d.getByRole('button', { name: 'Save' }))
      await waitForNetwork()
      expect(failures).toEqual([])
      expect((await oo()).outOfOrderCount).toBe(Number(count))
    }
    v.view.unmount()
  })
})
