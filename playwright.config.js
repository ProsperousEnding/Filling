import { defineConfig, devices } from '@playwright/test'

const origin = 'http://127.0.0.1:4173'
const rawBasePath = String(process.env.PLAYWRIGHT_BASE_PATH || process.env.VITE_BASE_PATH || '/').trim()
const basePath = rawBasePath === '/'
  ? '/'
  : `/${rawBasePath.replace(/^\/+|\/+$/gu, '')}/`
const baseURL = `${origin}${basePath}`

export default defineConfig({
  outputDir: (process.env.FILLING_TEST_ROOT || '.') + '/test-results',
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  snapshotPathTemplate: (process.env.FILLING_TEST_ROOT ? process.env.FILLING_TEST_ROOT + '/tests/e2e' : '{testDir}') + '/{testFilePath}-snapshots/{arg}-{projectName}{ext}',
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] }
    }
  ],
  webServer: {
    command: (process.env.PLAYWRIGHT_USE_BUILD === '1' ? '' : 'pnpm build && ')
      + 'pnpm exec vite preview --host 127.0.0.1 --port 4173',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000
  }
})
