import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '@/lib/api'
import { fetchDemoLogins, type DemoLogin } from '@/lib/demo-logins'
import { DemoLogins } from '@/components/auth/DemoLogins'

const ROLES: DemoLogin[] = [
  { key: 'owner', role: 'Hotel owner', what: 'Live hotel', email: 'owner@ezyhotels.com' },
  { key: 'manager', role: 'Manager', what: 'Desk board', email: 'manager@ezyhotels.com' },
]

describe('demo sign-ins', () => {
  beforeEach(() => vi.restoreAllMocks())

  it('come from the server, and are off when the server has none (404)', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: ROLES } as never)
    expect(await fetchDemoLogins()).toEqual(ROLES)
    vi.spyOn(api, 'get').mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
    expect(await fetchDemoLogins()).toEqual([])
    vi.spyOn(api, 'get').mockResolvedValueOnce({ data: '<html>' } as never)
    expect(await fetchDemoLogins()).toEqual([])
  })

  it('sign in as the role that was tapped', async () => {
    const onPick = vi.fn()
    render(<DemoLogins logins={ROLES} onPick={onPick} />)
    await userEvent.click(screen.getByTestId('demo-login-manager'))
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ key: 'manager' }))
  })
})
