import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Tiny client for the live API used by the live e2e specs and their seed.
 * Talks to the server directly (not through the Vite proxy).
 */
export const API_URL = process.env.LIVE_API_URL ?? 'http://localhost:4000'

export class ApiError extends Error {
  status: number
  body: unknown
  constructor(status: number, body: unknown, msg: string) {
    super(msg)
    this.status = status
    this.body = body
  }
}

export async function call<T = unknown>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json: unknown = text
  try { json = text ? JSON.parse(text) : null } catch { /* plain text */ }
  if (!res.ok) throw new ApiError(res.status, json, `${method} ${path} → ${res.status} ${text.slice(0, 400)}`)
  return json as T
}

// The server allows 5 logins a minute per IP, so access tokens are cached on
// disk (gitignored) and reused while they still work.
const TOKEN_CACHE = join(dirname(fileURLToPath(import.meta.url)), '.tokens.json')

function readCache(): Record<string, string> {
  try { return JSON.parse(readFileSync(TOKEN_CACHE, 'utf8')) as Record<string, string> } catch { return {} }
}

export async function login(email: string, password: string): Promise<string> {
  const cache = readCache()
  const cached = cache[email]
  if (cached) {
    try {
      await call('GET', '/auth/me', undefined, cached)
      return cached
    } catch { /* expired: log in again */ }
  }
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await call<{ tokens: { accessToken: string } }>('POST', '/auth/login', { email, password })
      writeFileSync(TOKEN_CACHE, JSON.stringify({ ...readCache(), [email]: r.tokens.accessToken }))
      return r.tokens.accessToken
    } catch (e) {
      if (!(e instanceof ApiError) || e.status !== 429 || attempt >= 6) throw e
      await new Promise((r) => setTimeout(r, 15_000))
    }
  }
}
