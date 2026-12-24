import { defineConfig } from '@playwright/test'

// `E2E_PORT` moves the test server, so several checkouts can run their tests side by side.
export const port = Number(process.env.E2E_PORT ?? 5183)
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/warm.ts',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 4),
  use: { baseURL },
  // An empty key beats the one in `.env.local`, so a test run never calls the paid model service.
  webServer: { command: `pnpm dev --host localhost --port ${port}`, url: baseURL, reuseExistingServer: false, env: { OPENAI_API_KEY: '' } },
})
