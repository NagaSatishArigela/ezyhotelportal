import './radix-jsdom'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AccountMenu } from '@/components/shared/AccountMenu'
import { accountInitials } from '@/lib/account-labels'
import { useAuthStore } from '@/store/auth.store'
import type { User } from '@/types'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, Link: ({ children, to, ...rest }: { children: React.ReactNode; to: string }) => <a href={to} {...rest}>{children}</a> }))

const owner: User = { id: 'u1', name: 'Ramesh Kumar', email: 'ramesh@example.test', phone: '9848012345', role: 'owner', avatarInitials: 'RK', onboardingStatus: 'approved' }

describe('AccountMenu', () => {
  beforeEach(() => {
    navigate.mockClear()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))
    useAuthStore.getState().setAuth(owner, 'header.e30.sig', false, 'refresh-1')
  })

  it('shows who is signed in, with role and hotel', async () => {
    const user = userEvent.setup()
    render(<AccountMenu roleLine="Owner · all access" context="Sea View Inn" />)
    // Radix menus open from the keyboard in jsdom (it has no real pointer events).
    screen.getByRole('button', { name: 'Account menu for Ramesh Kumar' }).focus()
    await user.keyboard('{Enter}')
    const menu = await screen.findByTestId('account-menu')
    expect(menu).toHaveTextContent('Ramesh Kumar')
    expect(menu).toHaveTextContent('ramesh@example.test')
    expect(menu).toHaveTextContent('Owner · all access · Sea View Inn')
    expect(screen.getByRole('menuitem', { name: 'My profile' })).toHaveAttribute('href', '/account')
  })

  it('signs out and tells the login page why', async () => {
    const user = userEvent.setup()
    render(<AccountMenu />)
    screen.getByRole('button', { name: 'Account menu for Ramesh Kumar' }).focus()
    await user.keyboard('{Enter}')
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(navigate).toHaveBeenCalledWith({ to: '/login', search: { reason: 'signed-out' } })
  })
})

it('makes initials from a name', () => {
  expect(accountInitials('Demo Super Admin')).toBe('DS')
  expect(accountInitials('', 'EH')).toBe('EH')
})
