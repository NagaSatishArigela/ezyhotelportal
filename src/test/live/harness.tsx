/**
 * Live smoke harness: one signed-in session per role (tokens cached in
 * e2e/live/.tokens.json because the server allows 5 logins a minute), render
 * any path through the real route tree, wait for the network to settle and
 * report every API call that failed.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { render, act } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router'
import type { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { routeTree } from '@/routeTree.gen'
import { api } from '@/lib/api'
import { queryClient } from '@/lib/queryClient'
import { portalLogin, portalSession, type PortalServerUser } from '@/lib/portal-api'
import { applyPartnerProperties, syncAuthToProperty } from '@/lib/partner-session'
import { useAuthStore } from '@/store/auth.store'
import { usePropertyStore } from '@/store/property.store'

const ROOT = path.resolve(__dirname, '../../..')
const TOKENS = path.join(ROOT, 'e2e/live/.tokens.json')
const STATE = path.join(ROOT, 'e2e/live/.state.json')

export const ACCOUNTS = {
  owner: ['owner@ezyhotels.com', 'Owner@123!'],
  manager: ['qa.manager@ezyhotels.test', 'Manager@123!'],
  admin: ['admin@ezyhotels.com', 'Admin@123!'],
  support: ['support@ezyhotels.com', 'Support@123!'],
  superAdmin: ['superadmin@ezyhotels.com', 'Admin@123!'],
} as const

export interface LiveState {
  mainPropertyId: string
  annexPropertyId: string
  draftPropertyId: string
  roomTypes: Record<string, string>
  bookings: { ref: string; id: string; status: string }[]
}
export const liveState = (): LiveState => JSON.parse(readFileSync(STATE, 'utf8')) as LiveState

// ── network tracking ───────────────────────────────────────────────────────
export interface Failure { method: string; url: string; status: number | string; body: string }
let pending = 0
export const failures: Failure[] = []
/** Every request the portal sent (method, url, JSON body), newest last. */
export const requests: { method: string; url: string; body: unknown }[] = []
api.interceptors.request.use((c: InternalAxiosRequestConfig) => {
  pending++
  let body: unknown = c.data
  if (typeof body === 'string') { try { body = JSON.parse(body) } catch { /* keep text */ } }
  requests.push({ method: (c.method ?? 'get').toUpperCase(), url: c.url ?? '', body })
  return c
})
api.interceptors.response.use(
  (r) => { pending--; return r },
  (e: AxiosError) => {
    pending--
    const url = e.config?.url ?? '?'
    const status = e.response?.status ?? e.code ?? 'network'
    // ownerPropertyRequest tries /owner/properties/:id/... then falls back on 404.
    const expectedFallback = status === 404 && /^\/owner\/properties\/[^/]+\/(settings|rooms)/.test(url)
    if (!expectedFallback) {
      failures.push({ method: (e.config?.method ?? '?').toUpperCase(), url, status, body: JSON.stringify(e.response?.data ?? '').slice(0, 300) })
    }
    return Promise.reject(e)
  },
)

async function settle(maxMs = 15_000) {
  const start = Date.now()
  let quietSince = Date.now()
  while (Date.now() - start < maxMs) {
    await act(async () => { await new Promise((r) => setTimeout(r, 100)) })
    if (pending > 0 || queryClient.isFetching() > 0 || queryClient.isMutating() > 0) quietSince = Date.now()
    else if (Date.now() - quietSince > 400) return
  }
}
export const waitForNetwork = settle

// ── sessions ───────────────────────────────────────────────────────────────
function readTokens(): Record<string, string> {
  try { return JSON.parse(readFileSync(TOKENS, 'utf8')) as Record<string, string> } catch { return {} }
}

export async function signIn(role: keyof typeof ACCOUNTS) {
  const [email, password] = ACCOUNTS[role]
  useAuthStore.getState().logout()
  usePropertyStore.getState().reset()
  queryClient.clear()
  const cached = readTokens()[email]
  let result
  if (cached) {
    try {
      const { data } = await api.get<PortalServerUser>('/auth/me', { headers: { Authorization: `Bearer ${cached}` } })
      result = await portalSession(data, { accessToken: cached, refreshToken: '' })
    } catch { result = undefined }
  }
  if (!result) {
    for (let i = 0; ; i++) {
      try { result = await portalLogin(email, password); break } catch (e) {
        if ((e as AxiosError).response?.status !== 429 || i > 6) throw e
        await new Promise((r) => setTimeout(r, 15_000))
      }
    }
    writeFileSync(TOKENS, JSON.stringify({ ...readTokens(), [email]: result.token }))
  }
  failures.length = 0
  useAuthStore.getState().setAuth(result.user, result.token, false, result.refreshToken || undefined)
  if (result.properties && result.properties.length > 0) applyPartnerProperties(result.properties)
  return result
}

// ── rendering ──────────────────────────────────────────────────────────────
export async function visit(pathname: string) {
  failures.length = 0
  const history = createMemoryHistory({ initialEntries: [pathname] })
  const router = createRouter({ routeTree, history })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await settle()
  return { router, view, path: () => router.state.location.pathname, failures: [...failures] }
}

export function pageText(): string {
  return (document.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

export function crashText(): string | null {
  const t = pageText()
  return t.includes('Something went wrong') ? t.slice(0, 300) : null
}

/** Make a property the active one, as the property switcher does. */
export function switchProperty(id: string) {
  usePropertyStore.getState().setActive(id)
  const p = usePropertyStore.getState().properties.find((x) => x.id === id)
  if (p) syncAuthToProperty(p)
  queryClient.clear()
}

/** Text of the main content area (falls back to the body). */
export function mainText(): string {
  const el = document.querySelector('main') ?? document.body
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}

const SUSPICIOUS = /\bNaN\b|\bundefined\b|Invalid Date|\[object Object\]|₹null|\bnull\b/
export function suspiciousText(): string | null {
  const t = mainText()
  const m = SUSPICIOUS.exec(t)
  return m ? t.slice(Math.max(0, m.index - 80), m.index + 80) : null
}
