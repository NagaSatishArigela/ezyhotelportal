/**
 * Direct calls to the live server (not through the portal), used to set up
 * bookings for the flow tests and to check what the portal did.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const API = process.env.LIVE_API_URL ?? 'http://localhost:4000'
const TOKENS = path.resolve(__dirname, '../../../e2e/live/.tokens.json')
/** Only used to move a booking's check-in into the past for the no-show flow. */
export const LIVE_DB = process.env.LIVE_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/quicknest_qa'

export async function server<T = unknown>(method: string, url: string, body?: unknown, token?: string): Promise<T> {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 300)}`)
  return (text ? JSON.parse(text) : null) as T
}

export async function serverToken(email: string, password: string): Promise<string> {
  let cache: Record<string, string> = {}
  try { cache = JSON.parse(readFileSync(TOKENS, 'utf8')) as Record<string, string> } catch { /* none yet */ }
  if (cache[email]) {
    try { await server('GET', '/auth/me', undefined, cache[email]); return cache[email] } catch { /* expired */ }
  }
  for (let i = 0; ; i++) {
    try {
      const r = await server<{ tokens: { accessToken: string } }>('POST', '/auth/login', { email, password })
      writeFileSync(TOKENS, JSON.stringify({ ...cache, [email]: r.tokens.accessToken }))
      return r.tokens.accessToken
    } catch (e) {
      if (!String(e).includes('→ 429') || i > 6) throw e
      await new Promise((r) => setTimeout(r, 15_000))
    }
  }
}

/** Next :00 or :30 at least `leadMin` minutes away. */
export function nextSlot(leadMin = 0): string {
  const t = new Date(Date.now() + leadMin * 60_000)
  t.setUTCSeconds(0, 0)
  const m = t.getUTCMinutes()
  t.setUTCMinutes(m === 0 || m === 30 ? m : m < 30 ? 30 : 60)
  return t.toISOString()
}

export interface GuestBooking { id: string; bookingRef: string; qrCode: string; status: string }

/** A paid app booking made by the demo guest (sandbox payment). */
export async function paidAppBooking(propertyId: string, roomTypeId: string, opts: { leadMin?: number; hours?: number; name: string }): Promise<GuestBooking> {
  const guest = await serverToken('demo.guest@payperhour.test', 'Guest@12345')
  const b = await server<{ id: string }>('POST', '/bookings', {
    propertyId, roomTypeId, checkInAt: nextSlot(opts.leadMin ?? 0), durationHours: opts.hours ?? 3,
    guestCount: 1, guestName: opts.name, guestPhone: '9876500002',
  }, guest)
  const order = await server<{ orderId: string }>('POST', `/bookings/${b.id}/payment/order`, {}, guest)
  const sim = await server<{ paymentId: string; signature: string }>('POST', `/bookings/${b.id}/payment/simulate`, { orderId: order.orderId }, guest)
  await server('POST', `/bookings/${b.id}/payment/verify`, { orderId: order.orderId, ...sim }, guest)
  return server<GuestBooking>('GET', `/bookings/${b.id}`, undefined, guest)
}

/** Move a booking so its check-in was `minutesAgo` minutes ago (dev DB only). */
export function backdateCheckIn(bookingId: string, minutesAgo: number, hours = 3) {
  if (!/^[0-9a-f-]{36}$/.test(bookingId)) throw new Error('bad id')
  execFileSync('psql', [LIVE_DB, '-q', '-c',
    `update bookings.bookings set check_in_at = now() - interval '${minutesAgo} minutes', ` +
    `check_out_at = now() - interval '${minutesAgo} minutes' + interval '${hours} hours', ` +
    `blocked_until = now() - interval '${minutesAgo} minutes' + interval '${hours} hours 30 minutes' where id = '${bookingId}'`])
}
