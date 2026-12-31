import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginPage } from '@/pages/auth/LoginPage'
import * as portalApi from '@/lib/portal-api'
import * as demoApi from '@/lib/demo-logins'
import type { PortalLoginResult } from '@/lib/portal-api'

// ── Minimal router + query wrapper ──────────────────────────
const mockNavigate = vi.fn()

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  }
})

vi.mock('@/store/auth.store', () => {
  const state = { setAuth: vi.fn(), user: null }
  const useAuthStore = Object.assign(
    (selector: (s: typeof state) => unknown) => selector(state),
    { getState: () => state },
  )
  return { useAuthStore }
})

vi.mock('@/lib/demo-logins', () => ({ fetchDemoLogins: vi.fn(async () => []), portalDemoLogin: vi.fn() }))

vi.mock('@/lib/portal-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/portal-api')>()
  return { ...actual, portalLogin: vi.fn() }
})

const loginMock = vi.mocked(portalApi.portalLogin)
const demoRolesMock = vi.mocked(demoApi.fetchDemoLogins)
const demoLoginMock = vi.mocked(demoApi.portalDemoLogin)

function loginResult(user: PortalLoginResult['user']): PortalLoginResult {
  return { user, token: 'mock.token', refreshToken: 'mock.refresh', properties: null }
}

function renderLogin() {
  return render(<LoginPage />)
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockNavigate.mockClear()
    loginMock.mockReset()
  })

  it('renders email, password, and submit button', () => {
    renderLogin()
    expect(screen.getByTestId('email-input')).toBeInTheDocument()
    expect(screen.getByTestId('password-input')).toBeInTheDocument()
    expect(screen.getByTestId('login-button')).toBeInTheDocument()
  })

  it('renders forgot password link', () => {
    renderLogin()
    expect(screen.getByText('Forgot password?')).toBeInTheDocument()
  })

  it('does not show demo accounts or a shared password', () => {
    renderLogin()
    expect(screen.queryByText(/Demo accounts/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Password for all/)).not.toBeInTheDocument()
  })

  it('shows validation error for invalid email', async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'notanemail')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => {
      expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
    })
  })

  it('shows validation error for short password', async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'owner@demo.com')
    await user.type(screen.getByTestId('password-input'), '123')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => {
      expect(screen.getByText('Password must be at least 6 characters')).toBeInTheDocument()
    })
  })

  it('continues to the listing flow after login from the website entry', async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u1', name: 'Applicant', email: 'owner@demo.com', phone: '', role: 'owner', avatarInitials: 'A',
    }))
    render(<LoginPage listingProperty />)
    await user.type(screen.getByTestId('email-input'), 'owner@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith({ to: '/list-property' }))
  })

  it('says why the login page is showing after a session ended', () => {
    render(<LoginPage reason="expired" />)
    expect(screen.getByTestId('login-notice')).toHaveTextContent('Your session ended. Sign in to carry on where you left off.')
  })

  it('returns an admin to the page they were on after signing in again', async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u2', name: 'Ankit Verma', email: 'admin@demo.com', phone: '', role: 'admin', avatarInitials: 'AV',
    }))
    render(<LoginPage reason="expired" returnTo="/admin/bookings?tab=disputes" />)
    await user.type(screen.getByTestId('email-input'), 'admin@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith({ href: '/admin/bookings?tab=disputes' }))
  })

  it("ignores a return address from another role's area", async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u2', name: 'Ankit Verma', email: 'admin@demo.com', phone: '', role: 'admin', avatarInitials: 'AV',
    }))
    render(<LoginPage returnTo="/super-admin/settings" />)
    await user.type(screen.getByTestId('email-input'), 'admin@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith({ to: '/admin/verification' }))
  })

  it('calls portalLogin with correct credentials', async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u1', name: 'Ravi Sharma', email: 'owner@demo.com', phone: '', role: 'owner',
      avatarInitials: 'RS', onboardingStatus: 'in_progress', onboardingStep: 1,
    }))
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'owner@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => expect(loginMock).toHaveBeenCalledWith('owner@demo.com', 'demo1234'))
  })

  it('navigates to onboarding on owner in-progress login', async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u1', name: 'Ravi Sharma', email: 'owner@demo.com', phone: '', role: 'owner',
      avatarInitials: 'RS', onboardingStatus: 'in_progress', onboardingStep: 1,
    }))
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'owner@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/owner/onboarding/step1' })
    })
  })

  it('navigates to admin on admin login', async () => {
    const user = userEvent.setup()
    loginMock.mockResolvedValueOnce(loginResult({
      id: 'u2', name: 'Ankit Verma', email: 'admin@demo.com', phone: '', role: 'admin',
      avatarInitials: 'AV',
    }))
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'admin@demo.com')
    await user.type(screen.getByTestId('password-input'), 'demo1234')
    await user.click(screen.getByTestId('login-button'))
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/admin/verification' })
    })
  })

  it('shows error toast on wrong credentials', async () => {
    const user = userEvent.setup()
    loginMock.mockRejectedValueOnce(new Error('Invalid email or password.'))
    renderLogin()
    await user.type(screen.getByTestId('email-input'), 'wrong@test.com')
    await user.type(screen.getByTestId('password-input'), 'wrongpass')
    await user.click(screen.getByTestId('login-button'))
    // Error toast is triggered — form doesn't navigate
    await waitFor(() => expect(mockNavigate).not.toHaveBeenCalled())
  })

  it('toggles password visibility', async () => {
    const user = userEvent.setup()
    renderLogin()
    const input = screen.getByTestId('password-input') as HTMLInputElement
    expect(input.type).toBe('password')
    await user.click(screen.getByLabelText('Show password'))
    expect(input.type).toBe('text')
    await user.click(screen.getByLabelText('Hide password'))
    expect(input.type).toBe('password')
  })
})

describe('loginErrorMessage', () => {
  it('turns HTTP errors into plain sign-in messages', async () => {
    const { AxiosError } = await import('axios')
    const { loginErrorMessage } = await import('@/lib/login-error')
    const res = (status: number, data: unknown) =>
      new AxiosError('Request failed', 'ERR', undefined, undefined, { status, data, statusText: '', headers: {}, config: {} as never })
    expect(loginErrorMessage(res(401, { error: { message: 'Invalid credentials' } }))).toBe('Invalid email or password.')
    expect(loginErrorMessage(res(429, { error: 'ThrottlerException: Too Many Requests' }))).toMatch(/Too many sign-in attempts/)
    expect(loginErrorMessage(new Error('Unable to load your account status.'))).toBe('Unable to load your account status.')
  })

  it('has no demo sign-ins when the server is not a staging server', async () => {
    demoRolesMock.mockResolvedValueOnce([])
    renderLogin()
    await waitFor(() => expect(demoRolesMock).toHaveBeenCalled())
    expect(screen.queryByTestId('demo-logins')).not.toBeInTheDocument()
  })

  it('signs in with one tap on a role offered by a staging server', async () => {
    demoRolesMock.mockResolvedValueOnce([{ key: 'staff', role: 'Front desk staff', what: 'Check-ins', email: 'frontdesk@ezyhotels.com' }])
    demoLoginMock.mockResolvedValue(loginResult({ id: 'u1', name: 'Front Desk', email: 'frontdesk@ezyhotels.com', role: 'owner' } as PortalLoginResult['user']))
    renderLogin()
    await userEvent.click(await screen.findByTestId('demo-login-staff'))
    await waitFor(() => expect(demoLoginMock).toHaveBeenCalledWith('staff'))
    expect(loginMock).not.toHaveBeenCalled()
  })
})
