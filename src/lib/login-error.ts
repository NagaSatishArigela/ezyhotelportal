import { isAxiosError } from 'axios'
import { apiErrorMessage } from './api-error'

/** What the sign-in form says when sign-in fails (never axios' "Request failed with status code 401"). */
export function loginErrorMessage(err: unknown): string {
  if (isAxiosError(err)) {
    const status = err.response?.status
    if (status === 401) return 'Invalid email or password.'
    if (status === 429) return 'Too many sign-in attempts. Wait a minute and try again.'
    if (status === 403) return apiErrorMessage(err, 'This account cannot sign in to the partner portal.')
  }
  return apiErrorMessage(err, 'Sign-in failed. Please try again.')
}
