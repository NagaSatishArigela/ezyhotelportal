import { test, expect } from '@playwright/test'
import { signIn, spaGoto } from './helpers.ts'

// Who lands where, and which pages a desk manager is kept out of.

test.describe.configure({ mode: 'serial' })

test('manager lands on Today and is sent back from owner-only pages', async ({ page }) => {
  await signIn(page, 'manager')
  await expect(page).toHaveURL(/\/owner\/today$/)
  await expect(page.getByRole('heading', { name: 'Today' }).first()).toBeVisible()
  for (const path of ['/owner/settings', '/owner/team', '/owner/analytics', '/owner/payouts', '/owner/properties']) {
    await spaGoto(page, path).catch(() => { /* the guard redirects before the URL settles */ })
    await expect(page).toHaveURL(/\/owner\/today$/)
  }
  // Rooms is read-only for a manager: prices show, no Edit buttons.
  await spaGoto(page, '/owner/rooms')
  await expect(page.getByText('Only the owner can change prices')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Edit .* rooms and prices$/ })).toHaveCount(0)
})

test('admin lands on the verification queue and cannot open the partner portal', async ({ page }) => {
  await signIn(page, 'admin')
  await expect(page).toHaveURL(/\/admin\/verification$/)
  await spaGoto(page, '/owner/today').catch(() => {})
  await expect(page).not.toHaveURL(/\/owner\//)
})

test('support lands on the support dashboard', async ({ page }) => {
  await signIn(page, 'support')
  await expect(page).toHaveURL(/\/support\/dashboard$/)
})

test('super admin lands on the dashboard and sees the stay settings', async ({ page }) => {
  await signIn(page, 'superAdmin')
  await expect(page).toHaveURL(/\/super-admin\/dashboard$/)
  await spaGoto(page, '/super-admin/settings')
  await expect(page.getByText('Walk-in commission %')).toBeVisible()
  await expect(page.getByText('Longest stay (days)')).toBeVisible()
})

test('signed out: partner pages send you to sign in', async ({ page }) => {
  await page.goto('/owner/today')
  await expect(page).toHaveURL(/\/login(\?|$)/)
})
