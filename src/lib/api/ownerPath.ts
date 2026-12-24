import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios'
import { api } from '../api'

/**
 * The M11 contract puts the owner endpoints under `/owner/properties/:id/…`,
 * while the live server still serves rooms and settings under
 * `/properties/:id/…`. Until both server branches merge, try the contract path
 * first and fall back to the legacy path only when the route itself is missing
 * (HTTP 404). Any other status (400, 403, 409…) is returned to the caller.
 */
export async function ownerPropertyRequest<T>(
  method: 'get' | 'patch' | 'post' | 'delete',
  propertyId: string,
  rest: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<AxiosResponse<T>> {
  const primary = `/owner/properties/${propertyId}/${rest}`
  const legacy = `/properties/${propertyId}/${rest}`
  const send = (url: string) =>
    method === 'get' || method === 'delete'
      ? api.request<T>({ ...config, method, url })
      : api.request<T>({ ...config, method, url, data: body })
  try {
    return await send(primary)
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return send(legacy)
    throw err
  }
}

/**
 * The server's error filter sends `{ success: false, statusCode, error }`
 * where `error` is a string or the exception's body (`{ message, ... }`).
 * Returns that body as an object (or null) so callers can read extra fields
 * such as `clashes`.
 */
export function apiErrorBody(err: unknown): Record<string, unknown> | null {
  if (!axios.isAxiosError(err)) return null
  const data = err.response?.data as Record<string, unknown> | undefined
  if (!data || typeof data !== 'object') return null
  const inner = data.error
  if (inner && typeof inner === 'object') return inner as Record<string, unknown>
  return data
}

/** Plain message from an API error, or the fallback. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (!axios.isAxiosError(err)) return fallback
  const data = err.response?.data as Record<string, unknown> | undefined
  if (data && typeof data.error === 'string' && data.error.trim()) return data.error
  const body = apiErrorBody(err)
  const msg = body?.message
  if (typeof msg === 'string' && msg.trim()) return msg
  if (Array.isArray(msg) && msg.every((m) => typeof m === 'string')) return msg.join(' ')
  return fallback
}

export function apiStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined
}
