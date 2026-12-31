import axios from 'axios'
import { api } from '../api'
import { apiBaseUrl } from '../api-base'

export interface AccountView {
  id: string
  name: string | null
  email: string
  phone: string
  isEmailVerified: boolean
  isPhoneVerified: boolean
  globalRole: string
  createdAt: string
}

export interface AccountSession {
  id: string
  device: string
  createdAt: string
  lastActiveAt: string
  current: boolean
}

export const accountKeys = {
  me: ['account', 'me'] as const,
  sessions: ['account', 'sessions'] as const,
}

export const accountApi = {
  get: () => api.get<AccountView>('/me/account').then((r) => r.data),
  updateName: (name: string) => api.patch<AccountView>('/me/account', { name }).then((r) => r.data),
  sendPhoneOtp: (phone: string) =>
    api.post<{ expiresIn: number; resendAfter: number; otp?: string }>('/me/account/phone/send-otp', { phone }).then((r) => r.data),
  verifyPhone: (phone: string, otp: string) => api.post<AccountView>('/me/account/phone/verify', { phone, otp }).then((r) => r.data),
  changeEmail: (email: string, currentPassword: string) =>
    api.post<AccountView>('/me/account/email', { email, currentPassword }).then((r) => r.data),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ changed: true; otherSessionsEnded: number }>('/me/account/password', { currentPassword, newPassword }).then((r) => r.data),
  sessions: () => api.get<AccountSession[]>('/me/account/sessions').then((r) => r.data),
  signOutOthers: () => api.post<{ ended: number }>('/me/account/sessions/sign-out-others').then((r) => r.data),
}

/** Signed-out calls: no token, no refresh retry. */
export const passwordResetApi = {
  forgot: (email: string) =>
    axios.post<{ sent: true; expiresIn: number; code?: string }>(`${apiBaseUrl()}/auth/password/forgot`, { email }, { timeout: 15000 }).then((r) => r.data),
  reset: (email: string, code: string, newPassword: string) =>
    axios.post<{ reset: true }>(`${apiBaseUrl()}/auth/password/reset`, { email, code, newPassword }, { timeout: 15000 }).then((r) => r.data),
}

export const PASSWORD_HINT = '8 or more characters with an uppercase letter, a lowercase letter, a number and a symbol.'
export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/
