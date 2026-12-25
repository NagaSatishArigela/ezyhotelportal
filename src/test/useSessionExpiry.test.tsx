import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionExpiry } from '@/hooks/useSessionExpiry'
import { useAuthStore } from '@/store/auth.store'

function jwtExpiringIn(seconds: number): string {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '')
  return `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + seconds })}.sig`
}

function signIn(token: string) {
  useAuthStore.setState({ token, isAuthenticated: true })
}

describe('useSessionExpiry', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    useAuthStore.setState({ token: null, isAuthenticated: false })
  })

  it('warns a minute before a 15-minute token runs out', () => {
    signIn(jwtExpiringIn(15 * 60))
    const { result } = renderHook(() => useSessionExpiry())
    expect(result.current.showWarning).toBe(false)
    act(() => { vi.advanceTimersByTime(14 * 60 * 1000 + 1000) })
    expect(result.current.showWarning).toBe(true)
  })

  it('does not warn straight away for a token that runs out months from now', () => {
    signIn(jwtExpiringIn(400 * 24 * 3600))
    const { result } = renderHook(() => useSessionExpiry())
    act(() => { vi.advanceTimersByTime(5_000) })
    expect(result.current.showWarning).toBe(false)
  })
})
