import { apiBaseUrl } from '@/lib/api-base'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { User, Role, OnboardingStatus } from '@/types'
import { isTokenExpired } from '@/lib/token'
import { useOnboardingStore } from './onboarding.store'
import { usePropertyStore } from './property.store'

interface AuthState {
  user: User | null
  token: string | null
  refreshToken: string | null
  isAuthenticated: boolean
  rememberMe: boolean

  setAuth: (user: User, token: string, rememberMe?: boolean, refreshToken?: string) => void
  setUser: (user: User) => void
  setToken: (token: string) => void
  setRefreshToken: (refreshToken: string) => void
  updateOnboardingStatus: (status: OnboardingStatus, step?: number) => void
  logout: () => void
  checkTokenExpiry: () => boolean // returns true if still valid
}

// The session is kept per browser tab, in sessionStorage, so a reload or an
// opened link keeps you signed in, and closing the tab signs you out there.
// Only the renewal key (refresh token) is kept; the short-lived access token
// stays in memory and is renewed at start-up. Nothing goes to localStorage,
// so tabs never share or race one renewal key.
const authStateStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === 'undefined') return null
    // Older versions kept a copy in localStorage for "Remember me"; drop it.
    localStorage.removeItem(name)
    return sessionStorage.getItem(name)
  },
  setItem: (name: string, value: string): void => {
    if (typeof window === 'undefined') return
    try {
      const parsed = JSON.parse(value) as { state?: { token?: unknown } }
      const { token: _t, ...safeState } = parsed.state ?? {}
      sessionStorage.setItem(name, JSON.stringify({ ...parsed, state: safeState }))
    } catch {
      sessionStorage.removeItem(name)
    }
  },
  removeItem: (name: string): void => {
    if (typeof window === 'undefined') return
    sessionStorage.removeItem(name)
    localStorage.removeItem(name)
  },
}

/**
 * The partner portal has two partner roles: owner (also an applicant whose
 * hotel is not approved yet) and manager (any hotel staff, including
 * develop's HOTEL_ADMIN and STAFF). Sessions or callers that still use the
 * older role names are mapped here, so every guard sees one vocabulary.
 */
export function withPartnerRole(user: User): User {
  if (user.role === 'applicant') return { ...user, role: 'owner' }
  if (user.role === 'hotel_admin' || user.role === 'staff') return { ...user, role: 'manager' }
  return user
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      refreshToken: null,
      isAuthenticated: false,
      rememberMe: false,

      setAuth: (incoming, token, rememberMe = false, refreshToken?) => {
        const user = withPartnerRole(incoming)
        if (user.role === 'owner')
          useOnboardingStore.getState().bindOwner(user.id, user.propertyId)
        set({ user, token, refreshToken: refreshToken ?? null, isAuthenticated: true, rememberMe })
      },

      setUser: (user) => set({ user: withPartnerRole(user) }),
      setToken: (token) => set({ token }),

      setRefreshToken: (refreshToken) => set({ refreshToken }),

      updateOnboardingStatus: (status, step) =>
        set((s) => ({
          user: s.user
            ? { ...s.user, onboardingStatus: status, onboardingStep: step ?? s.user.onboardingStep }
            : null,
        })),

      logout: () => {
        const refreshToken = get().refreshToken
        if (refreshToken) {
          void fetch(`${apiBaseUrl()}/auth/logout`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }), keepalive: true,
          }).catch(() => { /* Local cleanup must still complete when offline. */ })
        }
        usePropertyStore.getState().reset()
        useOnboardingStore.getState().reset()
        useOnboardingStore.persist.clearStorage()
        set({
          user: null,
          token: null,
          refreshToken: null,
          isAuthenticated: false,
          rememberMe: false,
        })
      },

      checkTokenExpiry: () => {
        const { token, refreshToken, logout } = get()
        if (!token) return false
        // isTokenExpired uses seconds-based JWT exp (not milliseconds like mock tokens)
        if (isTokenExpired(token)) {
          if (!refreshToken) logout()
          return false
        }
        return true
      },
    }),
    {
      name: 'stayflex-auth',
      storage: createJSONStorage(() => authStateStorage),
      // The access token is never stored, so after a reload the app starts
      // signed out and restoreSession() renews it from the stored renewal key
      // before the first page shows (see lib/restore-session.ts).
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.isAuthenticated = false
          state.token = null
        }
      },
    }
  )
)

// Derived selectors
export const selectUser = (s: AuthState) => s.user
export const selectRole = (s: AuthState): Role | null => s.user?.role ?? null
export const selectIsAuthenticated = (s: AuthState) => s.isAuthenticated
export const selectOnboardingStatus = (s: AuthState): OnboardingStatus =>
  s.user?.onboardingStatus ?? 'not_started'
export const selectIsApproved = (s: AuthState) => s.user?.onboardingStatus === 'approved'
