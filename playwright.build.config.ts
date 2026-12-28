import { defineConfig } from '@playwright/test'
import config from './playwright.config.ts'

// Никаких слушающих портов. Ответы приложения поступают из проверяемой сборки.
export default defineConfig({
  ...config,
  webServer: undefined,
  testMatch: process.env.LUNARIA_BUILD === 'server' ? '**/accounts.build.ts' : config.testMatch,
  outputDir: 'test-results/build',
  use: { ...config.use, baseURL: 'https://lunaria.test', serviceWorkers: 'block' },
  workers: 1,
})
