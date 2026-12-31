import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test'

const PORT = 4174
/** Tests a deployed site instead of the local build: `E2E_URL=https://juntools.vercel.app npm run test:e2e`. */
const deployedUrl = process.env.E2E_URL
/** A launcher for Playwright's WebKit on systems it does not support, such as Fedora (tests/manual/webkit.sh). */
const webkitLauncher = process.env.E2E_WEBKIT

const desktop = { viewport: { width: 1280, height: 900 } }
const phone = { viewport: { width: 390, height: 844 } }
const webkit: PlaywrightTestConfig['use'] = webkitLauncher ? { launchOptions: { executablePath: webkitLauncher } } : {}

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'node_modules/.cache/playwright',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // A test that passes only the second time is reported as flaky, not hidden
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: deployedUrl ?? `http://localhost:${PORT}`,
    locale: 'id-ID',
    actionTimeout: 15_000,
  },
  projects: [
    { name: 'chromium-desktop', use: { browserName: 'chromium', ...desktop } },
    { name: 'chromium-phone', use: { ...devices['Pixel 7'], ...phone } },
    { name: 'webkit-desktop', use: { browserName: 'webkit', ...desktop, ...webkit } },
    { name: 'webkit-phone', use: { ...devices['iPhone 15'], ...phone, ...webkit } },
  ],
  webServer: deployedUrl
    ? undefined
    : {
        command: 'node tests/e2e/server.ts',
        env: { PORT: String(PORT) },
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
      },
})
