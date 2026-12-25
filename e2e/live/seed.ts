/**
 * Seeds the live stack (local server + dev DB) with what the live e2e specs
 * need, through the public API only. Idempotent: a second run reuses what is
 * already there and writes the ids to e2e/live/.state.json.
 *
 *   node --experimental-strip-types e2e/live/seed.ts
 *
 * Needs: server on LIVE_API_URL (default http://localhost:4000) seeded with
 * `npm run prisma:seed` and `prisma/seed-demo-guest.ts`, NODE_ENV=development
 * and no SMS gateway (the OTP for the manager sign-up is read from the server
 * log at LIVE_SERVER_LOG).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiError, call, login } from './api.ts'

const here = dirname(fileURLToPath(import.meta.url))
export const STATE_FILE = join(here, '.state.json')
const SERVER_LOG = process.env.LIVE_SERVER_LOG ?? '/tmp/qa-server.log'

export const ACCOUNTS = {
  owner: { email: 'owner@ezyhotels.com', password: process.env.SEED_OWNER_PASSWORD ?? '' },
  admin: { email: 'admin@ezyhotels.com', password: process.env.SEED_ADMIN_PASSWORD ?? (process.env.SEED_ADMIN_PASSWORD ?? '') },
  superAdmin: { email: 'superadmin@ezyhotels.com', password: process.env.SEED_ADMIN_PASSWORD ?? (process.env.SEED_ADMIN_PASSWORD ?? '') },
  support: { email: 'support@ezyhotels.com', password: process.env.SEED_SUPPORT_PASSWORD ?? '' },
  guest: { email: 'demo.guest@payperhour.test', password: 'Guest@12345' },
  manager: { email: 'qa.manager@ezyhotels.test', password: 'Manager@123!', phone: '9811100001', name: 'Qa Manager' },
}

export interface LiveState {
  mainPropertyId: string
  annexPropertyId: string
  draftPropertyId: string
  roomTypes: Record<string, string>
  bookings: { ref: string; id: string; status: string }[]
}

const PHOTO = 'https://picsum.photos/seed/ezy/800/600.jpg'
// A tiny valid PDF, uploaded to the server's object storage (MinIO in CI)
// through a presigned URL, exactly as the onboarding screens do.
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

async function uploadDocument(propertyId: string, token: string): Promise<string> {
  const grant = await call<{ uploadUrl: string; url: string }>('POST', '/uploads/presign', {
    kind: 'document', propertyId, fileName: 'qa-document.pdf', contentType: 'application/pdf', size: PDF.byteLength,
  }, token)
  const put = await fetch(grant.uploadUrl, { method: 'PUT', headers: { 'content-type': 'application/pdf' }, body: PDF })
  if (!put.ok) throw new Error(`Document upload failed: ${put.status} ${(await put.text()).slice(0, 200)}`)
  return grant.url
}

function step1(name: string) {
  return {
    propertyName: name,
    propertyType: 'hotel',
    bookingPolicy: 'both',
    businessEntity: 'individual',
    ownerFirstName: 'Demo',
    ownerLastName: 'Owner',
    category: 'mid',
    description: 'Seeded by the portal QA suite.',
    receptionMobile: '9876500001',
  }
}
const STEP2 = {
  latitude: 17.7231,
  longitude: 83.3013,
  addressLine1: '12 Beach Road',
  addressLine2: 'Near RK Beach, Visakhapatnam',
  pincode: '530017',
  city: 'Visakhapatnam',
  state: 'Andhra Pradesh',
}
const STEP3 = {
  rooms: [
    { type: 'ac', count: 30, hourlyRate: 400, fulldayRate: 2400, maxOccupancy: 2 },
    { type: 'nonac', count: 30, hourlyRate: 250, fulldayRate: 1500, maxOccupancy: 2 },
    { type: 'suite', count: 10, hourlyRate: 900, fulldayRate: 5400, maxOccupancy: 3 },
    { type: 'dorm', count: 40, hourlyRate: 120, fulldayRate: 700, maxOccupancy: 1 },
  ],
  minBookingHours: 2,
  defaultCheckinTime: '12:00',
  defaultCheckoutTime: '11:00',
  amenities: ['WiFi', 'AC', 'Parking'],
  houseRules: {
    couple_friendly: 'yes', pet_friendly: 'no', party_allowed: 'no', alcohol_allowed: 'no',
    smoking_allowed: 'no', bachelor_groups: 'yes', id_proof_required: 'yes', outside_food: 'yes',
  },
}
const STEP4 = {
  photos: ['exterior', 'room', 'reception', 'washroom', 'common'].map((category, i) => ({
    category, url: PHOTO, isPrimary: i === 0, sortOrder: i,
  })),
}
const STEP5_BASE = {
  legalBusinessName: 'Demo Owner',
  pan: 'ABCPD1234E',
  bankAccountNumber: '123456789012',
  ifsc: 'HDFC0001234',
  accountHolderName: 'Demo Owner',
  tcAccepted: true,
  formCAcknowledged: true,
}
const DOCUMENT_TYPES = ['pan_card', 'id_proof', 'rental_agreement', 'cancelled_cheque', 'fire_safety_cert']

async function propertyFor(owner: string, name: string, approve: boolean, adminToken: string): Promise<string> {
  const mine = await call<{ id: string; name: string; status: string }[]>('GET', '/me/properties', undefined, owner)
  const found = mine.find((p) => p.name === name)
  if (found && (!approve || found.status === 'approved')) {
    if (approve) await call('PATCH', `/properties/${found.id}/settings`, { nightDesk: true }, owner)
    return found.id
  }
  const id = found?.id ?? (await call<{ propertyId: string }>('POST', '/properties/draft', {}, owner)).propertyId
  await call('PATCH', `/properties/${id}/step/1`, step1(name), owner)
  if (!approve) return id
  await call('PATCH', `/properties/${id}/step/2`, STEP2, owner)
  await call('PATCH', `/properties/${id}/step/3`, STEP3, owner)
  await call('PATCH', `/properties/${id}/step/4`, STEP4, owner)
  const documents = []
  for (const type of DOCUMENT_TYPES) documents.push({ type, url: await uploadDocument(id, owner) })
  await call('PATCH', `/properties/${id}/step/5`, { ...STEP5_BASE, documents }, owner)
  await call('POST', `/properties/${id}/submit`, {}, owner)
  await call('POST', `/admin/properties/${id}/approve`, {}, adminToken)
  // Night desk: app check-ins at any hour, so the seeded bookings (30 min to
  // 2 h from now) are valid whenever the suite runs, late evening included.
  await call('PATCH', `/properties/${id}/settings`, { nightDesk: true }, owner)
  return id
}

function latestOtp(after: number): string | null {
  if (!existsSync(SERVER_LOG)) return null
  const lines = readFileSync(SERVER_LOG, 'utf8').split('\n').slice(after)
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /\[DEV\] OTP for \S+: (\d{6})/.exec(lines[i])
    if (m) return m[1]
  }
  return null
}

async function ensureManager(owner: string, propertyId: string): Promise<void> {
  const m = ACCOUNTS.manager
  try {
    await login(m.email, m.password)
    return
  } catch { /* not registered yet */ }
  const { code } = await call<{ code: string }>('POST', `/owner/properties/${propertyId}/team/invites`, {
    name: m.name, phone: m.phone, email: m.email, role: 'MANAGER',
  }, owner)
  const before = existsSync(SERVER_LOG) ? readFileSync(SERVER_LOG, 'utf8').split('\n').length - 1 : 0
  await call('POST', '/auth/send-otp', { phone: m.phone })
  let otp: string | null = null
  for (let i = 0; i < 20 && !otp; i++) {
    await new Promise((r) => setTimeout(r, 250))
    otp = latestOtp(before)
  }
  if (!otp) throw new Error(`No dev OTP found in ${SERVER_LOG}`)
  const v = await call<{ verificationToken: string }>('POST', '/auth/verify-otp', { phone: m.phone, otp })
  await call('POST', '/auth/team-invite/register', {
    code, verificationToken: v.verificationToken, name: m.name, email: m.email, password: m.password,
  })
}

/** Next :00 or :30 in the future, at least `leadMin` minutes away, as ISO. */
function nextSlot(leadMin: number, offsetHours = 0): string {
  const t = new Date(Date.now() + leadMin * 60_000 + offsetHours * 3_600_000)
  t.setUTCSeconds(0, 0)
  const m = t.getUTCMinutes()
  t.setUTCMinutes(m === 0 || m === 30 ? m : m < 30 ? 30 : 60)
  return t.toISOString()
}

async function paidBooking(guest: string, propertyId: string, roomTypeId: string, checkInAt: string, hours: number, name: string) {
  const b = await call<{ id: string; bookingRef: string; status: string }>('POST', '/bookings', {
    propertyId, roomTypeId, checkInAt, durationHours: hours, guestCount: 1, guestName: name, guestPhone: '9876500001',
  }, guest)
  const order = await call<{ orderId: string }>('POST', `/bookings/${b.id}/payment/order`, {}, guest)
  const sim = await call<{ paymentId: string; signature: string }>(
    'POST', `/bookings/${b.id}/payment/simulate`, { orderId: order.orderId }, guest)
  await call('POST', `/bookings/${b.id}/payment/verify`, { orderId: order.orderId, ...sim }, guest)
  return { id: b.id, ref: b.bookingRef, status: 'confirmed' }
}

export async function seed(): Promise<LiveState> {
  const admin = await login(ACCOUNTS.admin.email, ACCOUNTS.admin.password)
  const owner = await login(ACCOUNTS.owner.email, ACCOUNTS.owner.password)
  const mainPropertyId = await propertyFor(owner, 'QA Residency Vizag', true, admin)
  const annexPropertyId = await propertyFor(owner, 'QA Annex Vizag', true, admin)
  const draftPropertyId = await propertyFor(owner, 'QA New Wing Draft', false, admin)

  const rooms = await call<{ id: string; type: string; count: number }[]>('GET', `/properties/${mainPropertyId}/rooms`, undefined, owner)
  const roomTypes = Object.fromEntries(rooms.map((r) => [r.type, r.id]))
  // Plenty of rooms so repeated test runs never run the hotel out of capacity.
  for (const r of rooms) {
    const want = STEP3.rooms.find((x) => x.type === r.type)?.count ?? r.count
    if (r.count < want) await call('PATCH', `/properties/${mainPropertyId}/rooms/${r.id}`, { count: want }, owner)
  }

  await ensureManager(owner, mainPropertyId)

  const prev: LiveState | null = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, 'utf8')) : null
  const bookings = prev?.mainPropertyId === mainPropertyId ? prev.bookings : []
  if (bookings.length === 0) {
    const guest = await login(ACCOUNTS.guest.email, ACCOUNTS.guest.password)
    const plan: [string, number, number, string][] = [
      ['ac', 30, 3, 'Seed Guest One'],
      ['nonac', 60, 2, 'Seed Guest Two'],
      ['suite', 90, 4, 'Seed Guest Three'],
      ['ac', 120, 24, 'Seed Guest Four'],
    ]
    for (const [type, lead, hours, name] of plan) {
      try {
        bookings.push(await paidBooking(guest, mainPropertyId, roomTypes[type], nextSlot(lead), hours, name))
      } catch (e) {
        console.warn('booking seed failed:', e instanceof ApiError ? e.message : e)
      }
    }
  }
  const state: LiveState = { mainPropertyId, annexPropertyId, draftPropertyId, roomTypes, bookings }
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2))
  return state
}

export function readState(): LiveState {
  return JSON.parse(readFileSync(STATE_FILE, 'utf8')) as LiveState
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  seed().then((s) => console.log(JSON.stringify(s, null, 2))).catch((e) => {
    console.error(e instanceof ApiError ? `${e.message}` : e)
    process.exit(1)
  })
}
