import { describe, it, expect, beforeAll } from 'vitest'
import { signIn, visit, crashText, mainText, suspiciousText, switchProperty, liveState, type ACCOUNTS } from './harness'

type Role = keyof typeof ACCOUNTS
const st = liveState()

const PAGES: Record<Role, { path: string; expectPath?: string | RegExp }[]> = {
  owner: [
    { path: '/owner/today' }, { path: '/owner/bookings' }, { path: `/owner/bookings/${st.bookings[0]?.id}` },
    { path: '/owner/availability' }, { path: '/owner/handover' }, { path: '/owner/day-close' }, { path: '/owner/register' },
    { path: '/owner/rooms' }, { path: '/owner/settings' }, { path: '/owner/team' }, { path: '/owner/analytics' },
    { path: '/owner/payouts' }, { path: '/owner/reviews' }, { path: '/owner/disputes' }, { path: '/owner/properties' },
    { path: '/owner/notifications' }, { path: '/owner/dashboard' }, { path: '/owner/status' },
  ],
  manager: [
    { path: '/', expectPath: '/owner/today' }, { path: '/owner/today' }, { path: '/owner/bookings' },
    { path: `/owner/bookings/${st.bookings[0]?.id}` }, { path: '/owner/availability' }, { path: '/owner/handover' },
    { path: '/owner/day-close' }, { path: '/owner/register' }, { path: '/owner/reviews' }, { path: '/owner/disputes' },
    { path: '/owner/settings', expectPath: '/owner/today' }, { path: '/owner/team', expectPath: '/owner/today' },
    { path: '/owner/analytics', expectPath: '/owner/today' }, { path: '/owner/payouts', expectPath: '/owner/today' },
    { path: '/owner/properties', expectPath: '/owner/today' }, { path: '/owner/rooms' },
    { path: '/owner/onboarding/step1', expectPath: /\/owner\/today/ },
  ],
  admin: [
    { path: '/admin/verification' }, { path: '/admin/properties' }, { path: '/admin/bookings' }, { path: '/admin/disputes', expectPath: '/admin/bookings' },
    { path: '/admin/payouts' }, { path: '/admin/reviews' }, { path: '/admin/users' }, { path: '/admin/analytics' },
    { path: '/owner/today', expectPath: '/admin/verification' },
  ],
  support: [
    { path: '/support/dashboard' }, { path: '/support/tickets' }, { path: '/support/users' },
    { path: '/admin/verification', expectPath: '/support/dashboard' },
  ],
  superAdmin: [
    { path: '/super-admin/dashboard' }, { path: '/super-admin/admins' }, { path: '/super-admin/settings' },
  ],
}

for (const role of Object.keys(PAGES) as Role[]) {
  describe(`live pages: ${role}`, () => {
    beforeAll(async () => {
      await signIn(role)
      if (role === 'owner') switchProperty(st.mainPropertyId)
    })
    for (const p of PAGES[role]) {
      it(`${p.path}`, async () => {
        const r = await visit(p.path)
        const report = { at: r.path(), crash: crashText(), failures: r.failures, odd: suspiciousText(), text: mainText().slice(0, 500) }
        console.log(`[${role}] ${p.path} → ${JSON.stringify(report)}`)
        expect(report.crash).toBeNull()
        expect(report.odd).toBeNull()
        expect(report.failures).toEqual([])
        if (p.expectPath instanceof RegExp) expect(r.path()).toMatch(p.expectPath)
        else expect(r.path()).toBe(p.expectPath ?? p.path)
        r.view.unmount()
      })
    }
  })
}
