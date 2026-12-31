/**
 * Owner Onboarding E2E — happy path + negative paths
 *
 * All backend calls are intercepted via page.route() — no live server needed.
 * Playwright provides a fresh browser context per test (empty localStorage),
 * so there is no per-test addInitScript cleanup.
 *
 * The IFSC directory, pincode lookup and uploads are answered by page.route mocks below.
 */

import { test, expect, type Page } from '@playwright/test'
import { goInApp } from './support/mock-session'

// ── Constants ────────────────────────────────────────────────────────────────

const DRAFT_ID = 'test-draft-001'

// Fake JWT — payload has exp=9999999999 so session-expiry hook stays quiet.
const MOCK_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9' +
  '.eyJzdWIiOiJ1c2VyLTAwMSIsImlhdCI6MTcxOTIzNjAwMCwiZXhwIjo5OTk5OTk5OTk5fQ' +
  '.fake-sig'

// 1×1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

function mockPhoto(name: string) {
  return { name: `${name}.png`, mimeType: 'image/png', buffer: PNG }
}

/** Owner whose draft property already exists, so photo and document uploads have somewhere to go. */
async function withExistingDraft(page: Page) {
  await page.route('**/api/me/properties', async (route) => {
    await route.fulfill({ json: [{ id: DRAFT_ID, name: 'The Park Oaks', city: 'Bengaluru', status: 'draft', role: 'OWNER', submissionRef: null, isActive: true }] })
  })
  await page.route('**/api/me/property-status', async (route) => {
    await route.fulfill({ json: { id: DRAFT_ID, status: 'draft', draftStep: null } })
  })
}

function mockPdf(name: string) {
  return { name: `${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(`%PDF-1.4 ${name}`) }
}

// Helper: wait for step heading (h1 only) to avoid matching both sidebar label and h1
function expectStepHeading(page: Page, title: string) {
  return expect(page.locator('h1').filter({ hasText: title })).toBeVisible({ timeout: 10000 })
}

// ── Shared helpers ───────────────────────────────────────────────────────────

async function setupApiMocks(page: Page) {
  await page.route('**/api/auth/login', async (route) => {
    if (route.request().method() !== 'POST') { await route.continue(); return }
    await route.fulfill({
      json: {
        user: {
          id: 'user-001',
          name: 'Ravi Nair',
          phone: '9876543210',
          email: 'owner@demo.com',
          globalRole: 'USER',
          status: 'active',
        },
        tokens: { accessToken: MOCK_JWT, refreshToken: MOCK_JWT, tokenType: 'Bearer', expiresIn: 900 },
      },
    })
  })

  await page.route('**/api/me/property-status', async (route) => {
    if (route.request().method() !== 'GET') { await route.continue(); return }
    await route.fulfill({ json: { id: null, status: null, draftStep: null } })
  })

  // A new owner has no property yet, so the portal sends them to the wizard.
  // The commission rate comes from the server (super admin default or the hotel's own rate).
  await page.route('**/api/pricing/commission**', async (route) => {
    await route.fulfill({ json: { commissionPct: 11, defaultPct: 11, isHotelRate: false, walkInCommissionPct: 0 } })
  })

  await page.route('**/api/me/properties', async (route) => {
    await route.fulfill({ json: [] })
  })

  await page.route('**/api/properties/draft', async (route) => {
    if (route.request().method() !== 'POST') { await route.continue(); return }
    await route.fulfill({ json: { propertyId: DRAFT_ID } })
  })

  await page.route(`**/api/properties/${DRAFT_ID}/step/**`, async (route) => {
    if (route.request().method() !== 'PATCH') { await route.continue(); return }
    await route.fulfill({ json: { ok: true, savedAt: new Date().toISOString() } })
  })

  await page.route(`**/api/properties/${DRAFT_ID}/submit`, async (route) => {
    if (route.request().method() !== 'POST') { await route.continue(); return }
    await route.fulfill({
      json: {
        propertyId: DRAFT_ID,
        status: 'pending_review',
        submissionRef: 'QN-2026-001',
        submittedAt: new Date().toISOString(),
      },
    })
  })

  // Photos and documents: the portal asks for a signed upload URL, then PUTs the file there.
  let uploadN = 0
  await page.route('**/api/uploads/presign', async (route) => {
    const { fileName } = (route.request().postDataJSON() ?? {}) as { fileName?: string }
    uploadN += 1
    await route.fulfill({
      json: {
        uploadUrl: `https://uploads.test/put/${uploadN}`,
        url: `https://cdn.test/files/${uploadN}-${encodeURIComponent(fileName ?? 'file')}`,
        key: `k-${uploadN}`,
      },
    })
  })
  await page.route('https://uploads.test/**', async (route) => { await route.fulfill({ status: 200, body: '' }) })
  await page.route('https://cdn.test/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
  })

  // The wizard looks IFSC codes up in Razorpay's public directory: answer it
  // here so the tests don't depend on the live service.
  const IFSC: Record<string, { BANK: string; BRANCH: string; CITY: string }> = {
    SBIN0001234: { BANK: 'State Bank of India', BRANCH: 'MG Road', CITY: 'Bengaluru' },
    HDFC0001234: { BANK: 'HDFC Bank', BRANCH: 'Connaught Place', CITY: 'New Delhi' },
  }
  await page.route('https://ifsc.razorpay.com/**', async (route) => {
    const code = new URL(route.request().url()).pathname.slice(1).toUpperCase()
    const row = IFSC[code]
    await route.fulfill(row ? { json: { ...row, IFSC: code } } : { status: 404, json: 'Not Found' })
  })

  // Reopening a saved application reads its draft (nothing saved yet here).
  await page.route(`**/api/properties/${DRAFT_ID}/draft`, async (route) => {
    if (route.request().method() !== 'GET') { await route.continue(); return }
    await route.fulfill({ json: { propertyId: DRAFT_ID, status: 'draft', draftStep: null, draftData: {}, compliance: null } })
  })

  // develop keeps an encrypted snapshot of unfinished forms on the server.
  let snapshot: Record<string, unknown> = {}
  await page.route('**/api/properties/*/application-state', async (route) => {
    if (route.request().method() === 'GET') { await route.fulfill({ json: snapshot }); return }
    snapshot = { ...snapshot, ...((route.request().postDataJSON() ?? {}) as Record<string, unknown>) }
    await route.fulfill({ json: { ok: true } })
  })

  await page.route('**/api/auth/refresh-token', async (route) => {
    await route.fulfill({ json: { accessToken: MOCK_JWT, refreshToken: MOCK_JWT } })
  })
}

async function loginAsOwner(page: Page) {
  await page.goto('/login')
  await page.getByTestId('email-input').fill('owner@demo.com')
  await page.getByTestId('password-input').fill('demo1234')
  await page.getByTestId('login-button').click()
  await expect(page).toHaveURL('/owner/onboarding/step1', { timeout: 8000 })
  // Step 1 opens on the documents checklist (develop) until step 1 has data;
  // the identity form follows.
  const start = page.getByRole('button', { name: 'Start listing' })
  const form = page.getByPlaceholder('As on government ID')
  await expect(start.or(form)).toBeVisible({ timeout: 8000 })
  if (await start.isVisible()) await start.click()
}

// Tokens live in memory only, so a full page load signs the owner out. Tests
// move between wizard steps with goInApp(), which keeps the running app.

/** Every required field on step 1, so Continue passes validation. */
async function fillStep1(page: Page, ownerName = 'Ravi Nair') {
  await page.getByPlaceholder('As on government ID').fill(ownerName)
  await page.getByPlaceholder('10-digit number').fill('9876543210')
  await page.getByPlaceholder('yourname@business.com').fill('ravi@theparkoaks.in')
  await page.getByPlaceholder('Exact name as per GST / PAN').fill('Ravi Nair Hospitality')
}

async function uploadDoc(page: Page, ariaLabel: string, docName: string) {
  await page.locator(`input[type="file"][aria-label="${ariaLabel}"]`).setInputFiles(mockPdf(docName))
  await expect(page.getByText(`${docName}.pdf`).first()).toBeVisible({ timeout: 6000 })
}

// ── Test suite setup ─────────────────────────────────────────────────────────

test.beforeEach(async ({ page }) => {
  await setupApiMocks(page)
})

// ══════════════════════════════════════════════════════════════════════════════
// HAPPY PATH
// ══════════════════════════════════════════════════════════════════════════════

test.describe('Happy Path — Owner Onboarding', () => {

  test('full 7-step wizard — all media, docs, consent → successful submission', async ({ page }) => {
    // 7 steps, photo and document uploads and the IFSC look-up exceed the 30s default
    test.setTimeout(90_000)
    await loginAsOwner(page)

    // ── Step 1 ────────────────────────────────────────────────────────────────
    await expect(page.getByText('Account & owner identity')).toBeVisible()

    await page.getByPlaceholder('As on government ID').fill('Ravi Nair')
    await page.getByPlaceholder('10-digit number').fill('9876543210')
    await page.getByPlaceholder('yourname@business.com').fill('ravi@theparkoaks.in')
    await page.locator('select').first().selectOption('llp')
    await page.getByPlaceholder('Exact name as per GST / PAN').fill('Ravi Nair Hospitality LLP')
    await page.getByPlaceholder('22AAAAA0000A1Z5').fill('29ABCDE1234F1Z5')
    await page.getByRole('button', { name: /Premium/ }).click()

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step2', { timeout: 8000 })

    // ── Step 2 ────────────────────────────────────────────────────────────────
    await expect(page.getByText('Property details')).toBeVisible()

    await page.getByPlaceholder('e.g. The Park Suites').fill('The Park Oaks')
    await page.getByLabel('Office Reception mobile number').fill('9876500001')
    await page.getByRole('button', { name: 'Hotel' }).click()
    await page.getByPlaceholder('Building, street, locality').fill('12 MG Road, Central Business District')
    await page.getByPlaceholder('Landmark area, sector, or nearby directions').fill('Opposite Trinity metro station')
    await page.getByPlaceholder('6 digits').fill('560001')
    await page.getByPlaceholder('6 digits').blur()
    await expect(page.getByPlaceholder('Auto-filled').first()).toHaveValue('Bengaluru', { timeout: 3000 })

    await page.locator('textarea').fill(
      'A premium boutique hotel in the heart of Bengaluru offering modern amenities and excellent service.'
    )

    await page.getByRole('button', { name: 'Wi-Fi' }).click()
    await page.getByRole('button', { name: 'Air conditioning' }).click()
    await page.getByRole('button', { name: 'Parking' }).click()
    await page.getByRole('button', { name: 'Swimming pool' }).click()
    await expect(page.getByText(/4 selected ✓/)).toBeVisible()

    await page.getByRole('button', { name: /Both hourly/i }).click()

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step3', { timeout: 8000 })

    // ── Step 3 ────────────────────────────────────────────────────────────────
    // Use h1 filter — sidebar also shows "Media & gallery" causing strict-mode violation
    await expectStepHeading(page, 'Media & gallery')

    await page.getByLabel('Exterior / entrance photo files', { exact: true }).setInputFiles(mockPhoto('front'))
    await expect(page.getByText('1 photo(s) uploaded')).toBeVisible({ timeout: 6000 })
    await page.getByLabel('Rooms photo files', { exact: true }).setInputFiles([mockPhoto('room-1'), mockPhoto('room-2')])
    await expect(page.getByText('2 photo(s) uploaded')).toBeVisible({ timeout: 6000 })

    await page.locator('textarea').fill('Photos taken post-renovation in April 2026.')

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step4', { timeout: 8000 })

    // ── Step 4 ────────────────────────────────────────────────────────────────
    await expectStepHeading(page, 'Rooms & pricing')

    await page.getByText(/8 rooms · King bed/).click()
    await expect(page.getByText('Hourly rate (₹/hr)')).toBeVisible()
    await expect(page.getByText('Full-day price (₹/24h)')).toBeVisible()

    // Room types are fixed and added once each: the next free type is Non-AC.
    await page.getByRole('button', { name: /Add Non-AC rooms/ }).click()
    await expect(page.getByText(/4 rooms · King bed/)).toBeVisible()

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step5', { timeout: 8000 })

    // ── Step 5 ────────────────────────────────────────────────────────────────
    await expectStepHeading(page, 'Documents & KYC')

    // entity=llp + hasGST=true: PAN, ownership, cheque, LLP agreement, incorporation and business licence are required
    await uploadDoc(page, 'PAN card', 'pan')
    await uploadDoc(page, 'Property ownership / lease', 'ownership')
    await uploadDoc(page, 'Cancelled cheque', 'cheque')
    await uploadDoc(page, 'GST certificate', 'gst')
    await uploadDoc(page, 'Fire safety certificate', 'fire')
    await uploadDoc(page, 'LLP agreement', 'llp')
    await uploadDoc(page, 'Certificate of incorporation', 'incorporation')
    // develop: a business licence is required for every listing.
    await uploadDoc(page, 'Business licence (trade / municipal / panchayat / government-issued business proof)', 'trade')

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step6', { timeout: 8000 })

    // ── Step 6 ────────────────────────────────────────────────────────────────
    await expectStepHeading(page, 'Bank & payouts')

    await page.locator('input[name="accountHolderName"]').fill('Ravi Nair Hospitality LLP')
    await page.locator('select[name="accountType"]').selectOption('current')
    await page.locator('input[type="password"]').fill('00112233445566')

    await page.getByPlaceholder('HDFC0001234').fill('HDFC0001234')
    await page.getByPlaceholder('HDFC0001234').blur()
    await expect(page.getByPlaceholder('Auto-filled from IFSC')).toHaveValue('HDFC Bank', { timeout: 3000 })
    await expect(page.getByText(/Connaught Place/)).toBeVisible()

    await page.locator('select[name="settlementPreference"]').selectOption('weekly')

    await page.locator('input[name="tdsConsent"]').check()
    await expect(page.locator('input[name="tdsConsent"]')).toBeChecked()
    await page.getByPlaceholder('ABCDE1234F').fill('ABCDE1234F')
    await page.locator('input[name="tcAccepted"]').check()
    await page.locator('input[name="formCAcknowledged"]').check()

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step7', { timeout: 8000 })

    // ── Step 7 ────────────────────────────────────────────────────────────────
    await expectStepHeading(page, 'Review & submit')

    // Use specific substrings that appear in only one checklist summary each
    await expect(page.getByText(/Ravi Nair · LLP/)).toBeVisible()
    await expect(page.getByText(/HDFC Bank/)).toBeVisible()

    await page.getByRole('checkbox').check()
    await expect(page.getByRole('checkbox')).toBeChecked()

    // Step 7 content button is FIRST in DOM; WizardShell footer button is LAST
    const contentSubmit = page.locator('button', { hasText: 'Submit for review' }).first()
    await expect(contentSubmit).toBeEnabled()

    await contentSubmit.click()
    await expect(page.getByText(/Application submitted/).first()).toBeVisible({ timeout: 6000 })
  })

  // ── Focused happy-path sub-tests ───────────────────────────────────────────

  test('auto-save indicator shows "Saved" after typing (debounce + persist)', async ({ page }) => {
    await loginAsOwner(page)
    await page.getByPlaceholder('As on government ID').fill('Ravi')
    // 1.5s debounce → "Saving…" (300ms) → "Saved" (persists 3s)
    // Check "Saved" only — the 300ms "Saving…" window is too narrow to catch reliably
    await expect(page.getByText(/Saved/)).toBeVisible({ timeout: 5000 })
  })

  test('wizard data persists across page reload through the saved application snapshot', async ({ page }) => {
    await withExistingDraft(page)
    await loginAsOwner(page)
    await page.getByPlaceholder('As on government ID').fill('Persistent Owner')
    await expect(page.getByText(/Saved/)).toBeVisible({ timeout: 5000 })

    // A reload keeps the owner signed in (the session is renewed from this tab).
    // Personal details are not kept in the browser: they come back from the server snapshot.
    await page.reload()
    await expect(page).toHaveURL(/\/owner\/onboarding/, { timeout: 6000 })
    await expect(page.getByPlaceholder('As on government ID')).toHaveValue('Persistent Owner', { timeout: 6000 })
  })

  test('Continue keeps step 1 off the browser and sends no partial step save', async ({ page }) => {
    // Server step 1 needs fields from portal steps 1 and 2, so nothing is sent
    // until step 2 is complete (a partial PATCH would be rejected with 400).
    await loginAsOwner(page)

    const step1Patches: string[] = []
    await page.route(`**/api/properties/${DRAFT_ID}/step/1`, async (route) => {
      step1Patches.push(route.request().url())
      await route.fulfill({ json: { ok: true } })
    })

    await page.getByPlaceholder('As on government ID').fill('Flush Test Owner')
    await page.getByPlaceholder('10-digit number').fill('9876543210')
    await page.getByPlaceholder('yourname@business.com').fill('flush@test.in')
    await page.getByPlaceholder('Exact name as per GST / PAN').fill('Flush Hospitality')

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step2', { timeout: 8000 })

    expect(step1Patches).toHaveLength(0)
    // Personal details stay out of localStorage (develop keeps them in the server snapshot).
    const saved = await page.evaluate(() => window.localStorage.getItem('stayflex-onboarding') ?? '')
    expect(saved).not.toContain('Flush Test Owner')
  })

  test('Back button returns to previous step without losing store data', async ({ page }) => {
    await loginAsOwner(page)
    await fillStep1(page, 'Back Nav Owner')

    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step2', { timeout: 8000 })

    await page.getByRole('button', { name: /Back/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step1', { timeout: 5000 })
    await expect(page.getByPlaceholder('As on government ID')).toHaveValue('Back Nav Owner')
  })

  test('Save & exit navigates to /owner/status', async ({ page }) => {
    await loginAsOwner(page)
    await page.getByRole('button', { name: 'Save & exit' }).click()
    await expect(page).toHaveURL('/owner/status', { timeout: 5000 })
  })

  test('commission comes from the server, not the property category', async ({ page }) => {
    await loginAsOwner(page)

    await page.getByRole('button', { name: /Premium/ }).click()
    await expect(page.getByText(/% commission/)).toHaveCount(0)

    await goInApp(page, '/owner/onboarding/step4')
    await expect(page.getByTestId('commission-rate')).toHaveText('Commission: 11% platform fee')
    await expect(page.getByText('This is the EzyHotels rate for every hotel.', { exact: false })).toBeVisible()
  })

  test('IFSC blur auto-fills bank name and branch in bank name input', async ({ page }) => {
    await loginAsOwner(page)
    await goInApp(page, '/owner/onboarding/step6')
    await expectStepHeading(page, 'Bank & payouts')

    await page.getByPlaceholder('HDFC0001234').fill('SBIN0001234')
    await page.getByPlaceholder('HDFC0001234').blur()
    await expect(page.getByPlaceholder('Auto-filled from IFSC')).toHaveValue(
      'State Bank of India', { timeout: 3000 }
    )
    await expect(page.getByText(/MG Road/)).toBeVisible()
  })

  test('bank step asks the owner to check the details and claims no verification', async ({ page }) => {
    await loginAsOwner(page)
    await goInApp(page, '/owner/onboarding/step6')
    await expectStepHeading(page, 'Bank & payouts')

    // No bank-verification provider is connected yet, so the wizard must not show a fake "Verified".
    await expect(page.getByText('Check these details carefully')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Verify now' })).toHaveCount(0)
    await expect(page.getByText('Verified', { exact: true })).toHaveCount(0)
  })

  test('step 4 with "both" policy shows Hourly rate and Full-day rate fields', async ({ page }) => {
    await loginAsOwner(page)
    await goInApp(page, '/owner/onboarding/step4')
    await expectStepHeading(page, 'Rooms & pricing')

    await page.getByText(/8 rooms · King bed/).click()
    await expect(page.getByText('Hourly rate (₹/hr)')).toBeVisible()
    await expect(page.getByText('Full-day price (₹/24h)')).toBeVisible()
  })

  test('sidebar marks step 1 as completed after advancing to step 2', async ({ page }) => {
    await loginAsOwner(page)
    await fillStep1(page)
    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page).toHaveURL('/owner/onboarding/step2', { timeout: 8000 })

    const sidebar = page.locator('aside')
    await expect(sidebar.getByText('Account & owner')).toBeVisible()
  })

})

// ══════════════════════════════════════════════════════════════════════════════
// NEGATIVE PATHS
// ══════════════════════════════════════════════════════════════════════════════

test.describe('Uploads — photos and KYC documents', () => {

  test.beforeEach(async ({ page }) => {
    await withExistingDraft(page)
    await loginAsOwner(page)
  })

  test('Step 3: photos upload into their category and the first becomes the cover', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step3')
    await expectStepHeading(page, 'Media & gallery')

    await page.getByLabel('Exterior / entrance photo files', { exact: true }).setInputFiles(mockPhoto('front'))
    await expect(page.getByText('1 photo(s) uploaded')).toBeVisible({ timeout: 6000 })
    await expect(page.getByText('Cover').first()).toBeVisible()

    await page.getByLabel('Rooms photo files', { exact: true }).setInputFiles([mockPhoto('r1'), mockPhoto('r2')])
    await expect(page.getByText('2 photo(s) uploaded')).toBeVisible({ timeout: 6000 })
  })

  test('Step 3: Continue without photos is blocked with a message', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step3')
    await expectStepHeading(page, 'Media & gallery')
    await page.getByRole('button', { name: /Continue/ }).click()
    await expect(page.getByText('Add at least one photo before continuing.')).toBeVisible({ timeout: 3000 })
    await expect(page).toHaveURL('/owner/onboarding/step3')
  })

  test('Step 5: oversized file (>10MB) shows size error in uploader', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step5')
    await expectStepHeading(page, 'Documents & KYC')

    const oversized = Buffer.alloc(11 * 1024 * 1024, 0)
    await page.locator('input[type="file"][aria-label="PAN card"]').setInputFiles({
      name: 'huge.pdf',
      mimeType: 'application/pdf',
      buffer: oversized,
    })
    await expect(page.getByText('File too large. Max 10MB.')).toBeVisible({ timeout: 2000 })
  })

  test('Step 5: valid document upload shows filename and success toast', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step5')
    await expectStepHeading(page, 'Documents & KYC')

    await page.locator('input[type="file"][aria-label="PAN card"]').setInputFiles(mockPdf('my-pan'))
    await expect(page.getByText('my-pan.pdf').first()).toBeVisible({ timeout: 6000 })
    await expect(page.getByText('PAN card uploaded')).toBeVisible({ timeout: 6000 })
  })

  test('Step 5: Remove resets the uploader to its empty state', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step5')
    await expectStepHeading(page, 'Documents & KYC')

    await page.locator('input[type="file"][aria-label="PAN card"]').setInputFiles(mockPdf('my-pan'))
    await expect(page.getByRole('button', { name: 'Remove PAN card' })).toBeVisible({ timeout: 6000 })
    await page.getByRole('button', { name: 'Remove PAN card' }).click()
    await expect(page.getByRole('button', { name: 'Upload PAN card' })).toBeVisible({ timeout: 3000 })
  })
})

test.describe('Negative Paths — Validation & Error States', () => {

  test.beforeEach(async ({ page }) => {
    await loginAsOwner(page)
  })

  // ── Step 2: amenity count badge ───────────────────────────────────────────

  test('Step 2: no amenities selected shows amber "0 selected (min 3)" badge', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step2')
    await expect(page.getByText('0 selected (min 3)')).toBeVisible()
  })

  test('Step 2: 2 selected amenities shows amber badge with (min 3) text', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step2')
    await page.getByRole('button', { name: 'Wi-Fi' }).click()
    await page.getByRole('button', { name: 'Air conditioning' }).click()
    await expect(page.getByText('2 selected (min 3)')).toBeVisible()
  })

  test('Step 2: 3rd amenity turns badge green with ✓ checkmark', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step2')
    await page.getByRole('button', { name: 'Wi-Fi' }).click()
    await page.getByRole('button', { name: 'Air conditioning' }).click()
    await page.getByRole('button', { name: 'Parking' }).click()
    await expect(page.getByText(/3 selected ✓/)).toBeVisible()
  })

  test('Step 2: deselecting an amenity decrements the count', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step2')
    await page.getByRole('button', { name: 'Wi-Fi' }).click()
    await expect(page.getByText('1 selected (min 3)')).toBeVisible()
    await page.getByRole('button', { name: 'Wi-Fi' }).click()
    await expect(page.getByText('0 selected (min 3)')).toBeVisible()
  })

  test('Step 2: pincode blur auto-fills city and state', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step2')
    await page.getByPlaceholder('6 digits').fill('400001')
    await page.getByPlaceholder('6 digits').blur()
    await expect(page.getByPlaceholder('Auto-filled').first()).toHaveValue('Mumbai', { timeout: 3000 })
    await expect(page.getByPlaceholder('Auto-filled').nth(1)).toHaveValue('Maharashtra')
  })

  // ── Step 6: IFSC & bank ───────────────────────────────────────────────────

  test('Step 6: unknown IFSC (valid format, not in mock) shows "IFSC not found" error', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step6')
    await expectStepHeading(page, 'Bank & payouts')

    await page.getByPlaceholder('HDFC0001234').fill('UNKN0999999')
    await page.getByPlaceholder('HDFC0001234').blur()
    await expect(page.getByRole('alert').filter({ hasText: /IFSC|bank name/i })).toBeVisible({ timeout: 5000 })
  })

  test('Step 6: IFSC failing format guard leaves bank name empty', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step6')
    await expectStepHeading(page, 'Bank & payouts')

    await page.getByPlaceholder('HDFC0001234').fill('INVALID')
    await page.getByPlaceholder('HDFC0001234').blur()
    await expect(page.getByPlaceholder('Auto-filled from IFSC')).toHaveValue('')
  })

  test('Step 6: account number field is masked (type=password)', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step6')
    await expectStepHeading(page, 'Bank & payouts')
    // Find by type (guaranteed from source); verify name attribute
    const accountInput = page.locator('input[type="password"]')
    await expect(accountInput).toBeVisible()
    await expect(accountInput).toHaveAttribute('name', 'accountNumber')
  })

  // ── Step 7: declaration & submission gate ─────────────────────────────────

  test('Step 7: content submit button is disabled when declaration is unchecked', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step7')
    await expectStepHeading(page, 'Review & submit')

    const contentSubmit = page.locator('button', { hasText: 'Submit for review' }).first()
    await expect(contentSubmit).toBeDisabled()
  })

  test('Step 7: checking declaration enables the content submit button', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step7')
    await expectStepHeading(page, 'Review & submit')

    await page.getByRole('checkbox').check()
    await expect(page.getByRole('checkbox')).toBeChecked()

    const contentSubmit = page.locator('button', { hasText: 'Submit for review' }).first()
    await expect(contentSubmit).toBeEnabled()
  })

  // develop creates the application before step 1, so the wizard can no longer
  // reach step 7 without one.
  test.fixme('Step 7: submitting without draftId shows "No draft found" error toast', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step7')
    await expectStepHeading(page, 'Review & submit')

    await page.getByRole('checkbox').check()
    await page.locator('button', { hasText: 'Submit for review' }).first().click()
    await expect(page.getByText(/No draft found/)).toBeVisible({ timeout: 3000 })
  })

  test('Step 7: incomplete checklist shows "Not completed" and "↗ Click to complete"', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step7')
    await expectStepHeading(page, 'Review & submit')

    await expect(page.getByText('Not completed').first()).toBeVisible()
    await expect(page.getByText('↗ Click to complete').first()).toBeVisible()
  })

  test('Step 7: the only submit button is the one under the declaration', async ({ page }) => {
    await goInApp(page, '/owner/onboarding/step7')
    await expectStepHeading(page, 'Review & submit')

    // The footer offers Back and Save & exit on the last step, not a second submit.
    await expect(page.locator('button', { hasText: 'Submit for review' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Save & exit' })).toBeVisible()
  })

})
