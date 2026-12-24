import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5183, strictPort: true },
  test: { include: ['src/**/*.test.ts', 'api/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
