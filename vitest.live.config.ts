import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

/**
 * Live smoke suite: renders every page through the real router in jsdom and
 * talks to the real server through the Vite dev server's /api proxy
 * (`npm run dev` on :3000, server on :4000, seeded with e2e/live/seed.ts).
 *
 *   npx vitest run -c vitest.live.config.ts
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  test: {
    globals: true,
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: process.env.LIVE_PORTAL_URL ?? 'http://localhost:3000/' } },
    setupFiles: ['./src/test/live/setup.ts'],
    include: ['src/test/live/**/*.live.test.tsx'],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
    css: false,
  },
})
