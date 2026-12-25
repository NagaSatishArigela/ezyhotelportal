import { expect, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { ACCOUNTS, readState } from './seed.ts'
import { call, login } from './api.ts'

export { ACCOUNTS, readState, call, login }

/** Sign in through the real form. Tokens are memory-only: never page.goto() after this, use spaGoto. */
export async function signIn(page: Page, who: keyof typeof ACCOUNTS) {
  const acc = ACCOUNTS[who]
  await page.goto('/login')
  await page.getByTestId('email-input').fill(acc.email)
  await page.getByTestId('password-input').fill(acc.password)
  await page.getByTestId('login-button').click()
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 })
}

/** Client-side navigation (keeps the in-memory session, unlike page.goto). */
export async function spaGoto(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[/$]/g, '\\$&')}$`))
}

/** Make a property the active one through the header switcher. */
export async function switchTo(page: Page, name: string) {
  const trigger = page.getByRole('button', { name: /Switch property\. Current:/ }).filter({ visible: true }).first()
  if ((await trigger.getAttribute('aria-label'))?.includes(name)) return
  await trigger.click()
  await page.getByRole('menuitem', { name: new RegExp(name) }).click()
  await expect(page.getByRole('button', { name: new RegExp(`Switch property\\. Current: ${name}`) }).filter({ visible: true }).first()).toBeVisible()
}

export function nextSlot(leadMin = 0): string {
  const t = new Date(Date.now() + leadMin * 60_000)
  t.setUTCSeconds(0, 0)
  const m = t.getUTCMinutes()
  t.setUTCMinutes(m === 0 || m === 30 ? m : m < 30 ? 30 : 60)
  return t.toISOString()
}

/** A paid app booking by the demo guest (sandbox payment). */
export async function paidAppBooking(propertyId: string, roomTypeId: string, name: string, hours = 3, leadMin = 0) {
  const guest = await login(ACCOUNTS.guest.email, ACCOUNTS.guest.password)
  const b = await call<{ id: string }>('POST', '/bookings', {
    propertyId, roomTypeId, checkInAt: nextSlot(leadMin), durationHours: hours, guestCount: 1, guestName: name, guestPhone: '9876500003',
  }, guest)
  const order = await call<{ orderId: string }>('POST', `/bookings/${b.id}/payment/order`, {}, guest)
  const sim = await call<{ paymentId: string; signature: string }>('POST', `/bookings/${b.id}/payment/simulate`, { orderId: order.orderId }, guest)
  await call('POST', `/bookings/${b.id}/payment/verify`, { orderId: order.orderId, ...sim }, guest)
  return call<{ id: string; bookingRef: string; qrCode: string }>('GET', `/bookings/${b.id}`, undefined, guest)
}

/** Dev DB only: move a booking's check-in into the past so the desk can act on it now. */
export function backdateCheckIn(bookingId: string, minutesAgo: number, hours = 3) {
  if (!/^[0-9a-f-]{36}$/.test(bookingId)) throw new Error('bad id')
  const db = process.env.LIVE_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/quicknest'
  execFileSync('psql', [db, '-q', '-c',
    `update bookings.bookings set check_in_at = now() - interval '${minutesAgo} minutes', ` +
    `check_out_at = now() - interval '${minutesAgo} minutes' + interval '${hours} hours', ` +
    `blocked_until = now() - interval '${minutesAgo} minutes' + interval '${hours} hours 30 minutes' where id = '${bookingId}'`])
}

/** Unique room numbers per run (a room can't hold two in-house guests). */
export const roomBase = 2000 + (Math.floor(Date.now() / 1000) % 7000)
