import { test, expect } from '@playwright/test'
import { ACCOUNTS, call, login, readState, roomBase, signIn } from './helpers.ts'

// Walk-in: the desk picks a free room type, the price comes from the hotel's rates.

test('manager: walk-in is checked in straight away', async ({ page }) => {
  const st = readState()
  const room = String(roomBase + 10 + (test.info().project.name === 'live-phone' ? 1 : 0))
  const name = `E2E Walk In ${room}`

  await signIn(page, 'manager')
  await page.getByRole('button', { name: /Walk-in/ }).filter({ visible: true }).first().click()
  const d = page.getByRole('dialog', { name: 'New walk-in' })
  await d.locator('input[type=radio][name=roomTypeId]:not([disabled])').first().check()
  await expect(d.getByTestId('walkin-price')).toContainText('Guest pays')
  await d.getByLabel('Guest name').fill(name)
  await d.getByLabel('Mobile number').fill('9876512399')
  await d.getByLabel(/Room number/).fill(room)
  await d.getByLabel('Last 4 digits of ID').fill('5678')
  const seen = d.getByLabel(/I have seen the original ID/)
  if (await seen.count()) await seen.check()
  await d.getByText('Hotel UPI').click()
  await d.getByRole('button', { name: /Check in · collect ₹/ }).click()
  await expect(d).toBeHidden()

  const mgr = await login(ACCOUNTS.manager.email, ACCOUNTS.manager.password)
  const found = await call<{ source: string; status: string; roomNumber: string }[]>(
    'GET', `/owner/properties/${st.mainPropertyId}/desk/search?q=${encodeURIComponent(name)}`, undefined, mgr)
  expect(found.some((b) => b.source === 'walk_in' && b.status === 'checked_in' && b.roomNumber === room)).toBe(true)
})
