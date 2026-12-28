import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DEMO_LOGINS, demoLoginsEnabled, demoPassword } from '@/lib/demo-logins'
import { DemoLogins } from '@/components/auth/DemoLogins'

describe('demo sign-ins', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('are off unless the build turns them on and sets the password', () => {
    expect(demoLoginsEnabled({})).toBe(false)
    expect(demoLoginsEnabled({ VITE_DEMO_LOGINS: 'true' })).toBe(false)
    expect(demoLoginsEnabled({ VITE_DEMO_PASSWORD: 'Demo@2026x' })).toBe(false)
    expect(demoLoginsEnabled({ VITE_DEMO_LOGINS: 'false', VITE_DEMO_PASSWORD: 'Demo@2026x' })).toBe(false)
    expect(demoPassword({ VITE_DEMO_LOGINS: 'true', VITE_DEMO_PASSWORD: ' Demo@2026x ' })).toBe('Demo@2026x')
  })

  it('cover every portal role with its own account', () => {
    const keys = DEMO_LOGINS.map((d) => d.key)
    expect(keys).toEqual(expect.arrayContaining(['owner', 'manager', 'staff', 'applicant', 'admin', 'support', 'superadmin']))
    expect(new Set(DEMO_LOGINS.map((d) => d.email)).size).toBe(DEMO_LOGINS.length)
  })

  it('sign in as the role that was tapped', async () => {
    const onPick = vi.fn()
    render(<DemoLogins onPick={onPick} />)
    await userEvent.click(screen.getByTestId('demo-login-manager'))
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ email: 'manager@ezyhotels.com' }))
  })
})
