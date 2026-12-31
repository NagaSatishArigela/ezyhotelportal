import { test, expect, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { ACCOUNTS, call, login, spaGoto } from './helpers.ts'

// A new hotel from sign-up to live, against the real server, storage and
// database: the owner signs up and fills every step with real photo and
// document uploads; the super admin reviews it with its pictures and sends
// it back with a change; the owner fixes it and resubmits; the super admin
// approves; the hotel is live for guests.
//
// Sign-up uses the same API calls as the website's sign-up page (phone OTP,
// then e-mail and password). The OTP comes from the dev server log.

const SERVER_LOG = process.env.LIVE_SERVER_LOG ?? '/tmp/qa-server.log'

// ── Files ───────────────────────────────────────────────────────────────

function crc32(buf: Buffer): number {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
/** A real 320×240 photo in one colour, so the reviewer's screen shows it. */
function photo(name: string, rgb: [number, number, number]) {
  const w = 320, h = 240
  const raw = Buffer.alloc((w * 3 + 1) * h)
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3
      const shade = 0.75 + 0.25 * ((x + y) / (w + h))
      raw[o] = rgb[0] * shade; raw[o + 1] = rgb[1] * shade; raw[o + 2] = rgb[2] * shade
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ])
  return { name: `${name}.png`, mimeType: 'image/png', buffer: png }
}
const pdf = (name: string) => ({
  name: `${name}.pdf`, mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'),
})

// ── Sign-up and sign-in ─────────────────────────────────────────────────

function latestOtp(after: number, phone: string): string | null {
  if (!existsSync(SERVER_LOG)) return null
  const lines = readFileSync(SERVER_LOG, 'utf8').split('\n').slice(after)
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /\[DEV\] OTP for (\S+): (\d{6})/.exec(lines[i])
    // The log masks the number to its first and last two digits.
    if (m && m[1].startsWith(phone.slice(0, 2)) && m[1].endsWith(phone.slice(-2))) return m[2]
  }
  return null
}

async function signUp(phone: string, email: string, password: string) {
  const before = existsSync(SERVER_LOG) ? readFileSync(SERVER_LOG, 'utf8').split('\n').length - 1 : 0
  await call('POST', '/auth/send-otp', { phone })
  let otp: string | null = null
  for (let i = 0; i < 40 && !otp; i++) {
    await new Promise((r) => setTimeout(r, 250))
    otp = latestOtp(before, phone)
  }
  if (!otp) throw new Error(`No dev OTP for ${phone} in ${SERVER_LOG}`)
  const v = await call<{ verificationToken: string }>('POST', '/auth/verify-otp', { phone, otp })
  await call('POST', '/auth/register', { verificationToken: v.verificationToken, email, password })
}

async function signInAs(page: Page, email: string, password: string) {
  // Start signed out: a session kept for this tab would skip the sign-in page.
  await page.goto('/login')
  await page.evaluate(() => sessionStorage.clear())
  await page.goto('/login')
  await page.getByTestId('email-input').fill(email)
  await page.getByTestId('password-input').fill(password)
  await page.getByTestId('login-button').click()
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 })
}

const heading = (page: Page, title: string) =>
  expect(page.locator('h1').filter({ hasText: title })).toBeVisible({ timeout: 15_000 })

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true })
}

async function continueTo(page: Page, step: number) {
  await page.getByRole('button', { name: /^Continue/ }).last().click()
  await expect(page).toHaveURL(new RegExp(`/owner/onboarding/step${step}$`), { timeout: 15_000 })
}

async function uploadDoc(page: Page, label: string, name: string) {
  await page.locator(`input[type="file"][aria-label="${label}"]`).setInputFiles(pdf(name))
  await expect(page.getByText(`${name}.pdf`).first()).toBeVisible({ timeout: 15_000 })
}

/** The reviewer's dialog for this hotel, opened from the verification queue. */
async function openReview(page: Page, propertyId: string) {
  await spaGoto(page, '/super-admin/verification')
  await page.getByTestId(`review-${propertyId}`).click()
  return page.getByRole('dialog')
}

// ── The journey ─────────────────────────────────────────────────────────

test.use({ actionTimeout: 20_000 })

test('a new hotel goes from sign-up to live, with a round of changes', async ({ page }) => {
  test.setTimeout(300_000)
  const run = String(Date.now()).slice(-8)
  const phone = `97${run}`
  const email = `new.owner.${run}@ezyhotels.test`
  const password = `Owner@${run}x`
  const hotel = `Sea Breeze Stays ${run.slice(-4)}`

  // Razorpay's public IFSC directory, answered here so the test doesn't hang on it.
  await page.route('https://ifsc.razorpay.com/**', (route) =>
    route.fulfill({ json: { BANK: 'HDFC Bank', BRANCH: 'Dwaraka Nagar', CITY: 'Visakhapatnam', IFSC: 'HDFC0001234' } }))

  // 1. Sign up, then sign in to the portal: a new owner starts the wizard.
  await signUp(phone, email, password)
  await signInAs(page, email, password)
  await expect(page).toHaveURL(/\/owner\/onboarding\/step1$/)
  const start = page.getByRole('button', { name: 'Start listing' })
  const nameField = page.getByPlaceholder('As on government ID')
  await expect(start.or(nameField)).toBeVisible({ timeout: 15_000 })
  if (await start.isVisible()) await start.click()

  // Step 1: owner and business.
  await heading(page, 'Account & owner identity')
  await nameField.fill('Lakshmi Rao')
  await page.getByPlaceholder('10-digit number').fill(phone)
  await page.getByPlaceholder('yourname@business.com').fill(email)
  await page.getByPlaceholder('Exact name as per GST / PAN').fill('Lakshmi Rao')
  await page.getByRole('button', { name: /Budget|Mid|Standard/ }).first().click()
  await shot(page, '01-owner-details')
  await continueTo(page, 2)

  // Step 2: the hotel.
  await page.getByPlaceholder('e.g. The Park Suites').fill(hotel)
  await page.getByLabel('Office Reception mobile number').fill('9876500011')
  await page.getByRole('button', { name: 'Hotels', exact: true }).click()
  await page.getByPlaceholder('Building, street, locality').fill('8 Beach Road, Lawsons Bay Colony')
  await page.getByPlaceholder('Landmark area, sector, or nearby directions').fill('Near Kailasagiri ropeway')
  const pin = page.getByPlaceholder('6 digits')
  await pin.fill('530017')
  await pin.blur()
  for (const [i, value] of ['Visakhapatnam', 'Andhra Pradesh'].entries()) {
    const auto = page.getByPlaceholder('Auto-filled').nth(i)
    if (await auto.isEditable() && !(await auto.inputValue())) await auto.fill(value)
  }
  await page.locator('textarea').first().fill('Bright sea-facing rooms by the hour or the day, five minutes from RK Beach.')
  for (const a of ['Wi-Fi', 'Air conditioning', 'Parking']) await page.getByRole('button', { name: a, exact: true }).click()
  await page.getByRole('button', { name: /Both hourly/i }).click()
  await shot(page, '02-hotel-details')
  await continueTo(page, 3)

  // Step 3: photos, uploaded to the real storage.
  await heading(page, 'Media & gallery')
  await page.getByLabel('Exterior / entrance photo files', { exact: true }).setInputFiles(photo('front', [40, 110, 200]))
  await expect(page.getByText('1 photo(s) uploaded').first()).toBeVisible({ timeout: 20_000 })
  await page.getByLabel('Rooms photo files', { exact: true }).setInputFiles([photo('room-1', [230, 150, 60]), photo('room-2', [60, 170, 110])])
  await expect(page.getByText('2 photo(s) uploaded').first()).toBeVisible({ timeout: 20_000 })
  await shot(page, '03-photos')
  await continueTo(page, 4)

  // Step 4: rooms and prices (the wizard starts with one room type filled in).
  await heading(page, 'Rooms & pricing')
  await shot(page, '04-rooms')
  await continueTo(page, 5)

  // Step 5: documents for a person running the hotel in their own name.
  await heading(page, 'Documents & KYC')
  await uploadDoc(page, 'PAN card', 'pan')
  await uploadDoc(page, 'Aadhaar / ID proof', 'aadhaar')
  await uploadDoc(page, 'Aadhaar back', 'aadhaar-back')
  await uploadDoc(page, 'Property ownership / lease', 'lease')
  await uploadDoc(page, 'Cancelled cheque', 'cheque')
  await uploadDoc(page, 'Business licence (trade / municipal / panchayat / government-issued business proof)', 'trade')
  await shot(page, '05-documents')
  await continueTo(page, 6)

  // Step 6: bank and payouts.
  await heading(page, 'Bank & payouts')
  await page.locator('input[name="accountHolderName"]').fill('Lakshmi Rao')
  await page.locator('select[name="accountType"]').selectOption('savings')
  await page.locator('input[type="password"]').first().fill('00112233445566')
  const ifsc = page.getByPlaceholder('HDFC0001234')
  await ifsc.fill('HDFC0001234')
  await ifsc.blur()
  await expect(page.getByPlaceholder('Auto-filled from IFSC')).toHaveValue('HDFC Bank', { timeout: 10_000 })
  const tds = page.locator('input[name="tdsConsent"]')
  if (await tds.count()) await tds.check()
  const pan = page.getByPlaceholder('ABCDE1234F')
  if (await pan.count()) await pan.fill('ABCPR1234K')
  await page.locator('input[name="tcAccepted"]').check()
  await page.locator('input[name="formCAcknowledged"]').check()
  await shot(page, '06-bank')
  await continueTo(page, 7)

  // Step 7: review and submit.
  await heading(page, 'Review & submit')
  await page.getByRole('checkbox').last().check()
  await shot(page, '07-review')
  await page.locator('button', { hasText: 'Submit for review' }).first().click()
  await expect(page.getByText(/Application submitted|under review/i).first()).toBeVisible({ timeout: 20_000 })
  await shot(page, '08-submitted')

  const ownerToken = await login(email, password)
  const mine = await call<{ id: string; name: string; status: string }[]>('GET', '/me/properties', undefined, ownerToken)
  const propertyId = mine.find((p) => p.name === hotel)?.id
  expect(propertyId, 'the application is saved on the server').toBeTruthy()
  expect(mine.find((p) => p.id === propertyId)?.status).toBe('pending_review')

  // 2. The super admin sees the whole application, pictures included, and asks for a change.
  await signInAs(page, ACCOUNTS.superAdmin.email, ACCOUNTS.superAdmin.password)
  let review = await openReview(page, propertyId!)
  await expect(review.getByText(hotel)).toBeVisible()
  const pictures = review.getByTestId('review-photo')
  await expect(pictures).toHaveCount(3, { timeout: 20_000 })
  for (let i = 0; i < 3; i++) {
    await expect.poll(() => pictures.nth(i).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth), { timeout: 20_000 }).toBe(320)
  }
  await expect(review.getByLabel('Uploaded documents').getByRole('listitem')).toHaveCount(6)
  await shot(page, '09-review-with-photos')
  await review.getByTestId('revise-btn').click()
  await review.getByTestId('revision-field-0').fill('Photos')
  await review.getByTestId('revision-reason-0').fill('Please add a photo of the reception.')
  await review.getByTestId('confirm-revision-btn').click()
  await expect.poll(async () => (await call<{ id: string; status: string }[]>('GET', '/me/properties', undefined, ownerToken)).find((p) => p.id === propertyId)?.status).toBe('needs_revision')
  await shot(page, '10-sent-back')

  // 3. The owner sees what to change, adds the photo and resubmits.
  await signInAs(page, email, password)
  await expect(page).toHaveURL(/\/owner\/status$/)
  await expect(page.getByText('Revisions needed')).toBeVisible()
  await expect(page.getByText('Please add a photo of the reception.')).toBeVisible()
  await shot(page, '11-owner-sees-changes')
  await page.getByRole('button', { name: /Review & resubmit/ }).click()
  await expect(page).toHaveURL(/\/owner\/onboarding\/step1$/)
  for (const step of [2, 3]) await continueTo(page, step)
  await heading(page, 'Media & gallery')
  await page.getByLabel('Reception / lobby photo files', { exact: true }).setInputFiles(photo('reception', [200, 70, 120]))
  await expect(page.getByRole('button', { name: 'Preview Reception / lobby photo' }).first()).toBeVisible({ timeout: 20_000 })
  await shot(page, '12-reception-photo-added')
  for (const step of [4, 5, 6, 7]) await continueTo(page, step)
  await page.getByRole('checkbox').last().check()
  await page.locator('button', { hasText: /Submit for review|Resubmit/ }).first().click()
  await expect.poll(async () => (await call<{ id: string; status: string }[]>('GET', '/me/properties', undefined, ownerToken)).find((p) => p.id === propertyId)?.status, { timeout: 20_000 }).toBe('pending_review')
  await shot(page, '13-resubmitted')

  // 4. The super admin sees the new photo and approves.
  await signInAs(page, ACCOUNTS.superAdmin.email, ACCOUNTS.superAdmin.password)
  review = await openReview(page, propertyId!)
  await expect(review.getByTestId('review-photo')).toHaveCount(4, { timeout: 20_000 })
  await expect(review.getByText('Reception', { exact: false }).first()).toBeVisible()
  await shot(page, '14-second-review')
  await review.getByTestId('approve-btn').click()
  await expect.poll(async () => (await call<{ id: string; status: string }[]>('GET', '/me/properties', undefined, ownerToken)).find((p) => p.id === propertyId)?.status).toBe('approved')

  // 5. The hotel is live: the owner lands on their dashboard and guests can open it.
  await signInAs(page, email, password)
  await expect(page).toHaveURL(/\/owner\/today$/, { timeout: 15_000 })
  await shot(page, '15-owner-dashboard')
  const listed = await call<unknown>('GET', `/properties/public/${propertyId}`)
  expect(JSON.stringify(listed)).toContain(hotel)
})
