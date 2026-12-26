import { test, expect } from '@playwright/test'

// The demo portal's one-tap sign-ins (VITE_DEMO_LOGINS=true), against the
// accounts and hotels that the server's `npm run seed:demo` makes. Each role
// lands on its own home screen with something to look at.

const ROLES: { key: string; lands: RegExp; shows: RegExp }[] = [
  { key: 'owner', lands: /\/owner\//, shows: /Today|Demo Residency/ },
  { key: 'manager', lands: /\/owner\//, shows: /Today|EzyHotels Demo Residency/ },
  { key: 'staff', lands: /\/owner\//, shows: /Today|EzyHotels Demo Residency/ },
  { key: 'applicant', lands: /\/owner\/status$/, shows: /Revisions needed/ },
  { key: 'admin', lands: /\/admin\/verification$/, shows: /Demo Residency Annex/ },
  { key: 'support', lands: /\/support\/dashboard$/, shows: /Support|Tickets/i },
  { key: 'superadmin', lands: /\/super-admin\/dashboard$/, shows: /Dashboard|Overview/i },
]

test.describe('demo sign-ins', () => {
  test.skip(process.env.VITE_DEMO_LOGINS !== 'true' || !process.env.VITE_DEMO_PASSWORD, 'Only for a demo build seeded with npm run seed:demo.')

  for (const r of ROLES) {
    test(`one tap signs in as ${r.key}`, async ({ page }) => {
      await page.goto('/login')
      await expect(page.getByTestId('demo-logins')).toBeVisible()
      await page.getByTestId(`demo-login-${r.key}`).click()
      await expect(page).toHaveURL(r.lands, { timeout: 20_000 })
      await expect(page.getByText(r.shows).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 })
      await page.screenshot({ path: test.info().outputPath(`demo-${r.key}.png`), fullPage: true })
    })
  }
})
