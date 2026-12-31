import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AccountMenu, accountInitials } from '@/components/shared/AccountMenu'
import { useAuthStore } from '@/store/auth.store'
import type { User } from '@/types'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
// Radix menus need real pointer events and layout, which jsdom lacks; the
// menu is drawn open here so the test checks what it shows and does.
vi.mock('@/components/ui/dropdown-menu', () => {
  type P = { children?: React.ReactNode; onSelect?: () => void; asChild?: boolean; className?: string; 'data-testid'?: string }
  const Pass = ({ children }: P) => <>{children}</>
  return {
    DropdownMenu: Pass,
    DropdownMenuTrigger: Pass,
    DropdownMenuContent: ({ children, ...rest }: P) => <div role="menu" data-testid={rest['data-testid']}>{children}</div>,
    DropdownMenuLabel: ({ children }: P) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuItem: ({ children, onSelect, asChild, ...rest }: P) =>
      asChild ? <div role="menuitem">{children}</div> : <button type="button" role="menuitem" data-testid={rest['data-testid']} onClick={onSelect}>{children}</button>,
  }
})

const owner: User = { id: 'u1', name: 'Ramesh Kumar', email: 'ramesh@example.test', phone: '9848012345', role: 'owner', avatarInitials: 'RK', onboardingStatus: 'approved' }

describe('AccountMenu', () => {
  beforeEach(() => {
    navigate.mockClear()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))
    useAuthStore.getState().setAuth(owner, 'header.e30.sig', false, 'refresh-1')
  })

  it('shows who is signed in, with role and hotel', async () => {
    render(<AccountMenu roleLine="Owner · all access" context="Sea View Inn" />)
    expect(screen.getByRole('button', { name: 'Account menu for Ramesh Kumar' })).toBeInTheDocument()
    const menu = screen.getByTestId('account-menu')
    expect(menu).toHaveTextContent('Ramesh Kumar')
    expect(menu).toHaveTextContent('ramesh@example.test')
    expect(menu).toHaveTextContent('Owner · all access · Sea View Inn')
  })

  it('signs out and tells the login page why', async () => {
    render(<AccountMenu />)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
    expect(navigate).toHaveBeenCalledWith({ to: '/login', search: { reason: 'signed-out' } })
  })
})

it('makes initials from a name', () => {
  expect(accountInitials('Demo Super Admin')).toBe('DS')
  expect(accountInitials('', 'EH')).toBe('EH')
})
