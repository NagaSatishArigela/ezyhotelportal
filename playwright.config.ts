import { defineConfig, devices } from '@playwright/test'

/**
 * Two kinds of specs:
 * - e2e/*.spec.ts mock the API in the browser (page.route) and need only the
 *   portal dev server.
 * - e2e/live/*.spec.ts run against the real stack: the dev server proxies
 *   /api to a local server (API_PROXY_TARGET, default http://localhost:4000)
 *   seeded by e2e/live/global.setup.ts. Run them with `npx playwright test
 *   --project=live`. The server allows 5 sign-ins a minute per IP; start it
 *   with NODE_ENV=test (no rate limits) for repeated runs.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    // PW_SCREENSHOT=on (the GitHub job) keeps a screenshot of every test.
    screenshot: process.env.PW_SCREENSHOT === 'on' ? 'on' : 'only-on-failure',
  },
  projects: [
    // hotel-roles and session-listing (from develop) expect their own dev
    // servers on ports 3187/3188 and develop's hotel picker, which the
    // partner shell replaced; they are not run here (see morning notes).
    { name: 'chromium', testIgnore: [/live\//, /hotel-roles\.spec/, /session-listing\.spec/], use: { ...devices['Desktop Chrome'] } },
    { name: 'live-setup', testMatch: /live\/global\.setup\.ts/ },
    {
      name: 'live',
      testMatch: /live\/.*\.spec\.ts/,
      dependencies: ['live-setup'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
    },
    {
      name: 'live-phone',
      testMatch: /live\/.*\.spec\.ts/,
      dependencies: ['live-setup'],
      fullyParallel: false,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
