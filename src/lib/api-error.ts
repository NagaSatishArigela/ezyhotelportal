import { isAxiosError } from 'axios'

interface ErrorBody {
  error?: string | { message?: string | string[]; code?: string; error?: string; [k: string]: unknown }
  message?: string | string[]
  code?: string
}

function body(err: unknown): ErrorBody | null {
  if (!isAxiosError(err)) return null
  const d = err.response?.data
  return d && typeof d === 'object' ? (d as ErrorBody) : null
}

function join(m: unknown): string | null {
  if (typeof m === 'string' && m.trim()) return m
  if (Array.isArray(m)) {
    const s = m.filter((x): x is string => typeof x === 'string').join(' ')
    return s || null
  }
  return null
}

/** The server's own message (Nest errors are wrapped by HttpExceptionFilter), shown to staff as is. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const b = body(err)
  if (b) {
    const e = b.error
    const msg = typeof e === 'string' ? join(e) : join(e?.message) ?? join(b.message)
    if (msg) return msg
  }
  if (isAxiosError(err) && !err.response) return 'Could not reach EzyHotels. Check the internet connection and try again.'
  if (!isAxiosError(err) && err instanceof Error && err.message) return err.message
  return fallback
}

/** A machine code such as "early_checkout", when the server sent one. */
export function apiErrorCode(err: unknown): string | null {
  const b = body(err)
  if (!b) return null
  const e = b.error
  if (e && typeof e === 'object') {
    if (typeof e.code === 'string') return e.code
    if (typeof e.message === 'string' && /^[a-z_]+$/.test(e.message)) return e.message
  }
  if (typeof b.code === 'string') return b.code
  if (typeof e === 'string' && /^[a-z_]+$/.test(e)) return e
  return null
}

export function apiErrorStatus(err: unknown): number | null {
  return isAxiosError(err) ? err.response?.status ?? null : null
}

/**
 * The server's error filter sends `{ success: false, statusCode, error }`
 * where `error` is a string or the exception's body (`{ message, ... }`).
 * Returns that body as an object (or null) so callers can read extra fields
 * such as `clashes`.
 */
export function apiErrorBody(err: unknown): Record<string, unknown> | null {
  const b = body(err) as Record<string, unknown> | null
  if (!b) return null
  const inner = b.error
  if (inner && typeof inner === 'object') return inner as Record<string, unknown>
  return b
}
