import { test, expect } from '@playwright/test'
import { ACCOUNTS, call, login, readState, signIn, spaGoto, switchTo } from './helpers.ts'

// Owner edits a room price, sees the server-quoted capped preview, saves.

test('owner: hourly price preview with the full-day cap, then save', async ({ page }) => {
  const st = readState()
  const owner = await login(ACCOUNTS.owner.email, ACCOUNTS.owner.password)
  type Room = { id: string; type: string; hourlyRatePaise: number }
  const ac = (await call<Room[]>('GET', `/properties/${st.mainPropertyId}/rooms`, undefined, owner)).find((r) => r.type === 'ac') as Room

  await signIn(page, 'owner')
  await switchTo(page, 'QA Residency Vizag')
  await spaGoto(page, '/owner/rooms')
  await page.getByRole('button', { name: 'Edit AC rooms and prices' }).click()
  await page.getByLabel('Hourly rate (₹)').fill('450')

  const preview = page.getByRole('table', { name: /Prices for 3, 6, 12 and 24 hour stays/ })
  await expect(preview.getByText('₹1,350')).toBeVisible() // 3 h × ₹450
  await expect(preview.getByText('₹2,400').first()).toBeVisible() // capped at the full-day price

  await page.getByRole('button', { name: 'Save AC' }).click()
  await expect.poll(async () =>
    (await call<Room[]>('GET', `/properties/${st.mainPropertyId}/rooms`, undefined, owner)).find((r) => r.type === 'ac')?.hourlyRatePaise,
  ).toBe(45_000)

  await call('PATCH', `/properties/${st.mainPropertyId}/rooms/${ac.id}`, { hourlyRate: ac.hourlyRatePaise / 100 }, owner)
})
