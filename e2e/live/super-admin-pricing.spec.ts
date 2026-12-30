import { test, expect } from '@playwright/test'
import { ACCOUNTS, call, login, readState, signIn, spaGoto } from './helpers.ts'

// The super admin sets the festival options and a hotel's own commission rate
// in the portal; the owner's festival screen and the server's commission
// follow. Real server. Settings are put back at the end.

const IST_MS = 330 * 60_000
const istDatePlus = (days: number) => new Date(Date.now() + IST_MS + days * 86_400_000).toISOString().slice(0, 10)

type Settings = { festivalMaxRaisePct: number; festivalPresetPercents: number[] }
type Fest = { id: string; key: string; name: string }

test('super admin: festival options and a hotel commission rate', async ({ page }) => {
  const st = readState()
  const admin = await login(ACCOUNTS.superAdmin.email, ACCOUNTS.superAdmin.password)
  const owner = await login(ACCOUNTS.owner.email, ACCOUNTS.owner.password)
  const before = await call<Settings>('GET', '/super-admin/settings', undefined, admin)
  const name = `QA Fest ${Date.now() % 100000}`
  const day = istDatePlus(15)

  try {
    await signIn(page, 'superAdmin')
    await spaGoto(page, '/super-admin/settings')

    // Festival limit and ready-made increases.
    await page.getByTestId('festival-max-input').fill('40')
    await page.getByTestId('festival-presets-input').fill('25, 15')
    await page.getByTestId('save-settings-btn').click()
    await expect.poll(async () => (await call<Settings>('GET', '/super-admin/settings', undefined, admin)).festivalPresetPercents).toEqual([15, 25])

    // A new festival every hotel can switch on.
    const form = page.getByRole('form', { name: 'Add festival' })
    await form.getByLabel('Festival').fill(name)
    await form.getByLabel('First day').fill(day)
    await form.getByLabel('Last day').fill(day)
    await form.getByRole('button', { name: 'Add festival' }).click()
    await expect(page.getByRole('listitem', { name })).toBeVisible()

    type View = { maxRaisePct: number; presetPercents: number[]; presets: Array<{ name: string }> }
    const view = await call<View>('GET', `/owner/properties/${st.mainPropertyId}/price-rules`, undefined, owner)
    expect(view.maxRaisePct).toBe(40)
    expect(view.presetPercents).toEqual([15, 25])
    expect(view.presets.map((p) => p.name)).toContain(name)

    // The hotel's own commission rate.
    await spaGoto(page, '/super-admin/properties')
    await page.getByLabel('Search directory').fill('QA Residency Vizag')
    await page.getByRole('button', { name: 'Actions for QA Residency Vizag' }).first().click()
    await page.getByRole('menuitem', { name: 'Set commission' }).click()
    await page.getByLabel('Commission for QA Residency Vizag (%)').fill('9')
    await page.getByRole('button', { name: 'Save rate' }).click()
    await expect(page.getByText('9% (own rate)').first()).toBeVisible()
    type Rate = { commissionPct: number; isHotelRate: boolean }
    const rate = await call<Rate>('GET', `/pricing/commission?propertyId=${st.mainPropertyId}`, undefined, owner)
    expect(rate).toMatchObject({ commissionPct: 9, isHotelRate: true })
  } finally {
    await call('PATCH', '/super-admin/settings', { festivalMaxRaisePct: before.festivalMaxRaisePct, festivalPresetPercents: before.festivalPresetPercents }, admin)
    await call('PATCH', `/super-admin/properties/${st.mainPropertyId}/commission`, { commissionPct: null }, admin)
    for (const f of await call<Fest[]>('GET', '/super-admin/festival-dates', undefined, admin)) {
      if (f.name === name) await call('DELETE', `/super-admin/festival-dates/${f.id}`, undefined, admin)
    }
  }
})
