import type { Role } from '@/types'

/** Why the login page is showing, so it can say so in plain words. */
export type LoginReason = 'signed-out' | 'expired' | 'security' | 'password-reset'

export const LOGIN_NOTICE: Record<LoginReason, string> = {
  'signed-out': "You've signed out.",
  expired: 'Your session ended. Sign in to carry on where you left off.',
  security: 'For your security, please sign in again.',
  'password-reset': 'Your password is changed. Sign in with the new one.',
}

export function parseLoginReason(value: unknown): LoginReason | undefined {
  return value === 'signed-out' || value === 'expired' || value === 'security' || value === 'password-reset' ? value : undefined
}

/**
 * Only same-site paths inside the portal are accepted as a return address,
 * so a link can never send someone to another site after they sign in.
 */
export function safeReturnTo(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512) return undefined
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return undefined
  if (/[\u0000-\u001f]/.test(value)) return undefined
  const path = value.split(/[?#]/)[0]
  if (path === '/' || path === '/login' || path.startsWith('/login/') || path === '/forgot-password' || path === '/sso' || path === '/join') return undefined
  return value
}

const AREA_BY_ROLE: Partial<Record<Role, string>> = {
  super_admin: '/super-admin',
  admin: '/admin',
  support: '/support',
  owner: '/owner',
  manager: '/owner',
  applicant: '/owner',
  hotel_admin: '/owner',
  staff: '/owner',
}

/** The return address is used only if it belongs to the area of the person who signed in. */
export function returnToFor(role: Role, value: unknown): string | undefined {
  const target = safeReturnTo(value)
  if (!target) return undefined
  const path = target.split(/[?#]/)[0]
  if (path === '/account' || path.startsWith('/account/')) return target
  const area = AREA_BY_ROLE[role]
  if (!area) return undefined
  return path === area || path.startsWith(area + '/') ? target : undefined
}

/** The page the browser is on now, to come back to after signing in again. */
export function currentPath(): string | undefined {
  if (typeof window === 'undefined') return undefined
  return safeReturnTo(window.location.pathname + window.location.search)
}
