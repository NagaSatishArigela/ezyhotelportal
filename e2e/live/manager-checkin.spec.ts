import { test, expect } from '@playwright/test'
import { ACCOUNTS, backdateCheckIn, call, login, paidAppBooking, readState, roomBase, signIn } from './helpers.ts'

// Front desk: scan the guest's QR, fill the check-in form, guest is in house.

test('manager: scan QR → check in', async ({ page }) => {
  const st = readState()
  const b = await paidAppBooking(st.mainPropertyId, st.roomTypes.ac, 'E2E Scan Guest')
  backdateCheckIn(b.id, 5)
  const room = String(roomBase + (test.info().project.name === 'live-phone' ? 1 : 0))

  await signIn(page, 'manager')
  await page.getByRole('button', { name: /Scan QR to check in/ }).filter({ visible: true }).first().click()
  const scan = page.getByRole('dialog')
  await scan.getByLabel('QR code').fill(b.qrCode)
  await scan.getByRole('button', { name: 'Check QR' }).click()

  const form = page.getByRole('dialog', { name: /Check in E2E Scan Guest/ })
  await form.getByLabel(/Room number/).fill(room)
  await form.getByLabel('Last 4 digits of ID').fill('4321')
  const seen = form.getByLabel(/I have seen the original ID/)
  if (await seen.count()) await seen.check()
  await form.getByRole('button', { name: 'Check in' }).click()
  await expect(page.getByText(`checked in to room ${room}`)).toBeVisible()

  const mgr = await login(ACCOUNTS.manager.email, ACCOUNTS.manager.password)
  const after = await call<{ status: string; roomNumber: string }>('GET', `/owner/properties/${st.mainPropertyId}/bookings/${b.id}`, undefined, mgr)
  expect(after.status).toBe('checked_in')
  expect(after.roomNumber).toBe(room)
})
