import { test, expect } from '@playwright/test'
import { ACCOUNTS, call, login, readState, signIn, spaGoto, switchTo } from './helpers.ts'

// Owner sets festival prices in Settings; the public quote on those dates
// shows the festival price, and other dates stay normal. Real server.

const IST_MS = 330 * 60_000
const istDatePlus = (days: number) => new Date(Date.now() + IST_MS + days * 86_400_000).toISOString().slice(0, 10)
const istNoon = (date: string) => new Date(`${date}T12:00:00+05:30`).toISOString()

type View = { rules: Array<{ id: string; name: string; presetKey: string | null }>; roomTypes: Array<{ id: string; name: string; hourlyRatePaise: number | null }> }

test('owner: festival prices from Settings change the price guests are quoted', async ({ page }) => {
  const st = readState()
  const owner = await login(ACCOUNTS.owner.email, ACCOUNTS.owner.password)
  const url = `/owner/properties/${st.mainPropertyId}/price-rules`
  // Start clean if an earlier run left rules behind.
  for (const r of (await call<View>('GET', url, undefined, owner)).rules) await call('DELETE', `${url}/${r.id}`, undefined, owner)

  const day = istDatePlus(9)
  await signIn(page, 'owner')
  await switchTo(page, 'QA Residency Vizag')
  await spaGoto(page, '/owner/settings')

  const panel = page.getByRole('region', { name: 'Festival prices' })
  await expect(panel.getByText('None yet.', { exact: false })).toBeVisible()
  await panel.getByRole('button', { name: 'Add your own dates' }).click()
  const form = panel.getByRole('form', { name: 'Add festival price' })
  await form.getByLabel('Name').fill('QA festival')
  await form.getByLabel('First day').fill(day)
  await form.getByLabel('Last day').fill(day)
  await form.getByRole('radio', { name: '20% more' }).click()
  await expect(form.getByTestId('festival-preview')).toContainText('→')
  await form.getByRole('button', { name: 'Add festival price' }).click()
  await expect(panel.getByRole('listitem', { name: 'QA festival' })).toBeVisible()

  // The public quote follows the check-in date.
  const view = await call<View>('GET', url, undefined, owner)
  const room = view.roomTypes.find((r) => r.hourlyRatePaise != null) as View['roomTypes'][number]
  type Q = { basePaise: number; festival: { name: string } | null }
  const fest = await call<Q>('POST', `/public/properties/${st.mainPropertyId}/quote`, { roomTypeId: room.id, hours: 3, checkInAt: istNoon(day) })
  const normal = await call<Q>('POST', `/public/properties/${st.mainPropertyId}/quote`, { roomTypeId: room.id, hours: 3, checkInAt: istNoon(istDatePlus(8)) })
  expect(fest.festival).toEqual({ name: 'QA festival' })
  expect(normal.festival).toBeNull()
  expect(fest.basePaise).toBeGreaterThan(normal.basePaise)

  // A ready-made festival switches on and off from the same panel.
  const diwali = panel.getByRole('checkbox', { name: /Diwali 2027/ })
  await diwali.check()
  await expect(panel.getByRole('listitem', { name: 'Diwali 2027' })).toBeVisible()
  await expect(diwali).toBeChecked()
  await diwali.uncheck()
  await expect(panel.getByRole('listitem', { name: 'Diwali 2027' })).toHaveCount(0)

  // Remove ours from the screen.
  await panel.getByRole('button', { name: 'Remove QA festival' }).click()
  await expect(panel.getByText('None yet.', { exact: false })).toBeVisible()
})
