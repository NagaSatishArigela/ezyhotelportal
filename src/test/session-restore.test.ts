import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'
import { restoreSession } from '@/lib/restore-session'
import { useAuthStore } from '@/store/auth.store'
import type { User } from '@/types'

const admin = { id: 'u-admin', name: 'Ankit Verma', email: 'admin@example.test', phone: '9000000103', role: 'admin', avatarInitials: 'AV' } as User
const jwt = (seconds: number) => 'header.' + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds })) + '.signature'

describe('session kept per tab', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))
    useAuthStore.getState().logout()
    sessionStorage.clear()
    localStorage.clear()
  })
  afterEach(() => vi.restoreAllMocks())

  it('stores the renewal key in this tab only, never the access token', () => {
    useAuthStore.getState().setAuth(admin, 'ACCESS-TOKEN', false, 'RENEWAL-KEY')
    const saved = sessionStorage.getItem('stayflex-auth') ?? ''
    expect(saved).toContain('RENEWAL-KEY')
    expect(saved).not.toContain('ACCESS-TOKEN')
    expect(localStorage.getItem('stayflex-auth')).toBeNull()
  })

  it('renews after a reload and signs the person back in', async () => {
    useAuthStore.setState({ user: admin, token: null, refreshToken: 'RENEWAL-KEY', isAuthenticated: false })
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { accessToken: jwt(900), refreshToken: 'ROTATED' } })
    await restoreSession()
    expect(post).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/refresh-token$/), { refreshToken: 'RENEWAL-KEY' }, expect.anything())
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, refreshToken: 'ROTATED' })
  })

  it('stays signed out when the server refuses the key', async () => {
    useAuthStore.setState({ user: admin, token: null, refreshToken: 'REVOKED', isAuthenticated: false })
    vi.spyOn(axios, 'post').mockRejectedValue({ response: { status: 401 } })
    await restoreSession()
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: false, refreshToken: null })
  })

  it('does nothing in a fresh tab', async () => {
    const post = vi.spyOn(axios, 'post')
    await restoreSession()
    expect(post).not.toHaveBeenCalled()
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })
})
