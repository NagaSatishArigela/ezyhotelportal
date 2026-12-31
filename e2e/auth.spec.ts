import { test, expect } from '@playwright/test'
import { mockDemoLogin } from './support/mock-session'

test.describe('Auth — Login flows', () => {
  test.beforeEach(async ({ page }) => {
    await mockDemoLogin(page)
    // Clear persisted auth before each test
    await page.goto('/login')
    await page.evaluate(() => localStorage.removeItem('stayflex-auth'))
  })

  test('shows login page without demo credentials', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByTestId('email-input')).toBeVisible()
    await expect(page.getByTestId('password-input')).toBeVisible()
    await expect(page.getByTestId('login-button')).toBeVisible()
    await expect(page.getByText(/Demo accounts/i)).toHaveCount(0)
    await expect(page.getByText(/demo1234/i)).toHaveCount(0)
  })

  test('Owner (onboarding) → redirects to /owner/onboarding/step1', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('email-input').fill('owner@demo.com')
    await page.getByTestId('password-input').fill('demo1234')
    await page.getByTestId('login-button').click()
    await expect(page).toHaveURL('/owner/onboarding/step1', { timeout: 5000 })
  })

  test('Owner (approved) → redirects to /owner/today', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('email-input').fill('approved@demo.com')
    await page.getByTestId('password-input').fill('demo1234')
    await page.getByTestId('login-button').click()
    await expect(page).toHaveURL('/owner/today', { timeout: 5000 })
  })

  test('Admin → redirects to /admin/verification', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('email-input').fill('admin@demo.com')
    await page.getByTestId('password-input').fill('demo1234')
    await page.getByTestId('login-button').click()
    await expect(page).toHaveURL('/admin/verification', { timeout: 5000 })
  })

  test('Support → redirects to /support/dashboard', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('email-input').fill('support@demo.com')
    await page.getByTestId('password-input').fill('demo1234')
    await page.getByTestId('login-button').click()
    await expect(page).toHaveURL('/support/dashboard', { timeout: 5000 })
  })

  test('wrong password → shows error toast, stays on login', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('email-input').fill('owner@demo.com')
    await page.getByTestId('password-input').fill('wrongpass')
    await page.getByTestId('login-button').click()
    await expect(page.getByText('Invalid email or password.')).toBeVisible({ timeout: 3000 })
    await expect(page).toHaveURL('/login')
  })

  test('empty form submit → shows validation errors', async ({ page }) => {
    await page.goto('/login')
    await page.getByTestId('login-button').click()
    await expect(page.getByText('Enter a valid email address')).toBeVisible()
  })

  test('forgot password link navigates to forgot-password page', async ({ page }) => {
    await page.goto('/login')
    await page.getByText('Forgot password?').click()
    await expect(page).toHaveURL('/forgot-password')
  })

  test('forgot password emails a code, then sets a new password', async ({ page }) => {
    await page.route('**/api/auth/password/forgot', async (route) => {
      await route.fulfill({ json: { sent: true, expiresIn: 900, code: '123456' } })
    })
    await page.route('**/api/auth/password/reset', async (route) => {
      await route.fulfill({ json: { reset: true } })
    })
    await page.goto('/forgot-password')
    await page.getByPlaceholder('you@example.com').fill('owner@demo.com')
    await page.getByRole('button', { name: 'Email me a code' }).click()
    await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible()
    await expect(page.getByTestId('staging-reset-code')).toContainText('123456')
    await page.getByLabel('Code from the email').fill('123456')
    await page.getByLabel('New password', { exact: true }).fill('Fresh@2026x')
    await page.getByLabel('New password again').fill('Fresh@2026x')
    await page.getByRole('button', { name: 'Set new password' }).click()
    await expect(page).toHaveURL(/\/login\?reason=password-reset/)
    await expect(page.getByTestId('login-notice')).toHaveText('Your password is changed. Sign in with the new one.')
  })

  test('a full page reload signs the user out (tokens are memory-only)', async ({ page }) => {
    // Admin lands on /admin/verification, which calls the live properties API —
    // mock it so an unmocked 401 doesn't trigger logout and redirect back to /login.
    await page.route('**/api/admin/properties**', async (route) => {
      await route.fulfill({ json: { items: [], total: 0, page: 1, limit: 20 } })
    })

    // Log in first
    await page.goto('/login')
    await page.getByTestId('email-input').fill('admin@demo.com')
    await page.getByTestId('password-input').fill('demo1234')
    await page.getByTestId('login-button').click()
    await expect(page).toHaveURL('/admin/verification', { timeout: 5000 })

    // A reload drops the in-memory tokens, so the sign-in page shows again.
    await page.goto('/login')
    await expect(page).toHaveURL('/login')
    await expect(page.getByTestId('login-button')).toBeVisible()
  })

  test('unauthenticated user visiting /owner/dashboard → redirected to /login', async ({ page }) => {
    await page.goto('/owner/dashboard')
    // The login page keeps where they were going, to return there after signing in.
    await expect(page).toHaveURL(/\/login\?redirect=.*owner.*dashboard/, { timeout: 3000 })
  })

  test('password toggle shows/hides password', async ({ page }) => {
    await page.goto('/login')
    const pwdInput = page.getByTestId('password-input')
    await pwdInput.fill('demo1234')
    await expect(pwdInput).toHaveAttribute('type', 'password')
    await page.getByLabel('Show password').click()
    await expect(pwdInput).toHaveAttribute('type', 'text')
    await page.getByLabel('Hide password').click()
    await expect(pwdInput).toHaveAttribute('type', 'password')
  })
})
