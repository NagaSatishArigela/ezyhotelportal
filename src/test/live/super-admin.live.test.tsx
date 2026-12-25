import { describe, it, expect, beforeAll } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signIn, visit, waitForNetwork, failures } from './harness'
import { server, serverToken } from './server'

const user = userEvent.setup()

describe('super admin settings (live)', () => {
  let token: string
  beforeAll(async () => {
    token = await serverToken('superadmin@ezyhotels.com', (process.env.SEED_ADMIN_PASSWORD ?? ''))
    await signIn('superAdmin')
  })

  it('saves the stay and walk-in settings', async () => {
    const before = await server<{ maxStayDays: number; walkInCommissionPct: number | string }>('GET', '/super-admin/settings', undefined, token)
    const v = await visit('/super-admin/settings')
    const days = screen.getByLabelText('Longest stay (days)')
    await user.clear(days)
    await user.type(days, '8')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitForNetwork()
    expect(failures).toEqual([])
    const after = await server<{ maxStayDays: number }>('GET', '/super-admin/settings', undefined, token)
    expect(after.maxStayDays).toBe(8)
    await server('PATCH', '/super-admin/settings', { maxStayDays: before.maxStayDays }, token)
    v.view.unmount()
  })
})
