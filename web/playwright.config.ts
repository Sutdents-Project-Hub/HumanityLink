import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/warm.ts',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 4,
  use: { baseURL: 'http://localhost:5183' },
  webServer: { command: 'pnpm dev --host localhost', url: 'http://localhost:5183', reuseExistingServer: false },
})
