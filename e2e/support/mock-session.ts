import type { Page } from '@playwright/test'

/**
 * The mocked e2e specs sign in with the dev "demo" buttons (owner@demo.com …,
 * password demo1234). Those accounts only ever existed in the old MSW mocks,
 * so this answers sign-in and the session look-ups in the browser instead.
 * Specs still mock the page APIs they test themselves.
 */
type Demo = { id: string; name: string; phone: string; globalRole: 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'SUPPORT'; property?: { status: string } }

const DEMO: Record<string, Demo> = {
  'owner@demo.com': { id: 'u-owner', name: 'Ravi Sharma', phone: '9000000101', globalRole: 'USER', property: { status: 'draft' } },
  'approved@demo.com': { id: 'u-approved', name: 'Priya Nair', phone: '9000000102', globalRole: 'USER', property: { status: 'approved' } },
  'admin@demo.com': { id: 'u-admin', name: 'Ankit Verma', phone: '9000000103', globalRole: 'ADMIN' },
  'support@demo.com': { id: 'u-support', name: 'Sana Iqbal', phone: '9000000104', globalRole: 'SUPPORT' },
  'superadmin@demo.com': { id: 'u-super', name: 'Meera Rao', phone: '9000000105', globalRole: 'SUPER_ADMIN' },
}
export const DEMO_PASSWORD = 'demo1234'
export const DEMO_PROPERTY_ID = '00000000-0000-4000-8000-000000000001'

function fakeJwt(sub: string, role: string): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '')
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub, id: sub, role, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
}

export async function mockDemoLogin(page: Page) {
  let signedIn: Demo | null = null

  await page.route('**/api/auth/login', async (route) => {
    const { email, password } = route.request().postDataJSON() as { email: string; password: string }
    const demo = DEMO[email]
    if (!demo || password !== DEMO_PASSWORD) {
      await route.fulfill({ status: 401, json: { success: false, statusCode: 401, error: 'Invalid email or password.' } })
      return
    }
    signedIn = demo
    await route.fulfill({
      json: {
        user: { id: demo.id, name: demo.name, phone: demo.phone, email, globalRole: demo.globalRole, status: 'active' },
        tokens: { accessToken: fakeJwt(demo.id, demo.globalRole), refreshToken: 'mock-refresh', tokenType: 'Bearer', expiresIn: 3600 },
      },
    })
  })

  await page.route('**/api/me/properties', async (route) => {
    const p = signedIn?.property
    await route.fulfill({
      json: p ? [{ id: DEMO_PROPERTY_ID, name: 'Demo Residency', city: 'Mumbai', status: p.status, role: 'OWNER', submissionRef: null, isActive: true }] : [],
    })
  })

  await page.route('**/api/me/property-status', async (route) => {
    const p = signedIn?.property
    await route.fulfill({ json: p ? { id: DEMO_PROPERTY_ID, status: p.status, draftStep: null } : { id: null, status: 'draft', draftStep: null } })
  })
}

/**
 * Navigate inside the running app without a full page load. Tokens are kept
 * in memory only, so page.goto() after signing in would sign the user out.
 * Falls back to page.goto() when no app page is loaded yet.
 */
export async function goInApp(page: Page, path: string) {
  if (!page.url().startsWith('http')) {
    await page.goto(path)
    return
  }
  await page.evaluate((p) => {
    window.history.pushState(window.history.state, '', p)
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  }, path)
  await page.waitForURL((url) => url.pathname + url.search === path || url.pathname === path.split('?')[0])
}
