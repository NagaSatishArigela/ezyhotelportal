/**
 * One-tap demo sign-ins for the staging portal, so the team can try every
 * role without typing. The server decides: a staging server (STAGING_MODE=true)
 * lists its demo roles at GET /demo/roles and signs one in at POST
 * /demo/login. Any other server answers 404 there, so the buttons never
 * show, and no demo e-mail or password is built into the portal.
 */
import { api } from './api'
import { portalSession, type PortalLoginResult, type PortalServerUser, type PortalTokens } from './portal-api'

export interface DemoLogin {
  key: string
  role: string
  what: string
  email: string
}

/** The demo roles this server offers, or [] when it has none (not staging). */
export async function fetchDemoLogins(): Promise<DemoLogin[]> {
  try {
    const { data } = await api.get<DemoLogin[]>('/demo/roles')
    return Array.isArray(data) ? data.filter((d) => d && typeof d.key === 'string' && typeof d.role === 'string') : []
  } catch {
    return []
  }
}

/** Signs in as a demo role on a staging server. */
export async function portalDemoLogin(key: string): Promise<PortalLoginResult> {
  const { data } = await api.post<{ user: PortalServerUser; tokens: PortalTokens }>('/demo/login', { role: key })
  return portalSession(data.user, data.tokens)
}
