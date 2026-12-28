import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const port = Number(process.env.LUNARIA_TEST_PORT ?? 4281)
const baseURL = 'http://127.0.0.1:' + port

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  testIgnore: '**/cloud/**',
  timeout: 45_000,
  outputDir: 'test-results/' + port,
  retries: 0,
  workers: 2,
  fullyParallel: true,
  forbidOnly: true,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1366, height: 768 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
      },
    },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run preview -- --port ' + port + ' --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
  },
})
