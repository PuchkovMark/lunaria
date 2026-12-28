import { defineConfig } from '@playwright/test'
import config from './playwright.config.ts'

if (!process.env.LUNARIA_LAB_PORT) throw new Error('Запустите npm run test:docker')
export default defineConfig({
  ...config,
  testDir: './tests/cloud',
  testIgnore: [],
  outputDir: 'test-results/docker-' + process.env.LUNARIA_LAB_PORT,
  use: { ...config.use, baseURL: 'http://127.0.0.1:' + process.env.LUNARIA_LAB_PORT },
  workers: 1,
  timeout: 90000,
  fullyParallel: false,
  webServer: undefined,
})
