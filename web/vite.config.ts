import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Connect, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Serves `/api/*` locally (dev and preview) from the same function files Vercel runs.
 * It reads `OPENAI_*` from `.env.local`, turns the Node request into a standard Request, and hands it to the function.
 * Each call imports the file fresh, so edits apply without a restart.
 */
function apiRoutes(): Plugin {
  const middleware = (root: string, mode: string): Connect.NextHandleFunction => async (req: IncomingMessage, res: ServerResponse, next) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
    const match = /^\/api\/([a-z-]+)$/.exec(url.pathname)
    if (!match) return next()
    for (const [key, value] of Object.entries(loadEnv(mode, root, 'OPENAI_'))) process.env[key] ??= value
    try {
      const file = pathToFileURL(`${root}/api/${match[1]}.ts`)
      file.searchParams.set('t', String(Date.now()))
      const handler = (await import(/* @vite-ignore */ file.href)) as { default?: { fetch?: (request: Request) => Promise<Response> | Response } }
      if (!handler.default?.fetch) return next()
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
      const request = new Request(url, {
        method: req.method, headers: req.headers as Record<string, string>,
        ...(hasBody ? { body: Readable.toWeb(req) as unknown as ReadableStream, duplex: 'half' } : {}),
      } as RequestInit)
      const response = await handler.default.fetch(request)
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end('{"error":"The function could not run"}')
    }
  }
  return {
    name: 'humanitylink-api',
    configureServer(server) { server.middlewares.use(middleware(server.config.root, server.config.mode)) },
    configurePreviewServer(server) { server.middlewares.use(middleware(server.config.root, server.config.mode)) },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiRoutes()],
  // Discover every dependency at start so the dev server does not re-optimise and reload a page mid-test.
  server: { port: 5183, strictPort: true, warmup: { clientFiles: ['./src/main.tsx', './src/pages/*.tsx', './src/ui/**/*.tsx'] } },
  optimizeDeps: { entries: ['index.html', 'src/pages/*.tsx'] },
  test: { include: ['src/**/*.test.ts', 'api/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
