import { defineConfig, devices } from '@playwright/test'

/**
 * E2E smoke tests against the production build (run `pnpm build` first). The server applies
 * dist/client/_headers like Cloudflare Pages, including the generated CSP, so every test also
 * fails on CSP violations (see e2e/fixtures.ts).
 */
// Own port, never reused: a dev/preview server on a common port would test the wrong build.
const PORT = Number(process.env.E2E_PORT ?? 4319)

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // The audience's setup: Korean UI (follows the browser), Korean time zone.
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `node scripts/serve-dist.ts --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
})
