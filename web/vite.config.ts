import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { createServer, loadEnv, type Connect, type Plugin, type ViteDevServer } from 'vite'
import { defineConfig } from 'vitest/config'
import { licencePlugin } from './scripts/licences.ts'

/**
 * Serves `/api/*` locally (dev and preview) from the same function files Vercel runs.
 * Vite loads them, so TypeScript and the engine's `.js` import paths resolve the way the platform's compiler resolves them.
 * Settings come from `OPENAI_*` in the environment or `.env.local`, which stay on this side of the request.
 */
function apiRoutes(): Plugin {
  type Load = (file: string) => Promise<Record<string, unknown>>
  const middleware = (root: string, mode: string, load: Load): Connect.NextHandleFunction => {
    const fromShell = new Set(Object.keys(process.env))
    return async (req: IncomingMessage, res: ServerResponse, next) => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
      const name = /^\/api\/([a-z-]+)$/.exec(url.pathname)?.[1]
      if (!name) return next()
      const file = `/api/${name}.ts`
      const json = (status: number, error: string) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ error })) }
      if (!existsSync(`${root}${file}`)) return json(404, 'not-found')
      for (const [key, value] of Object.entries(loadEnv(mode, root, 'OPENAI_'))) if (!fromShell.has(key)) process.env[key] = value
      try {
        const handler = (await load(file)).default as { fetch: (request: Request) => Promise<Response> | Response }
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
        const request = new Request(url, {
          method: req.method, headers: req.headers as Record<string, string>,
          ...(hasBody ? { body: Readable.toWeb(req) as unknown as ReadableStream, duplex: 'half' } : {}),
        } as RequestInit)
        const response = await handler.fetch(request)
        res.statusCode = response.status
        response.headers.forEach((value, key) => res.setHeader(key, value))
        res.end(Buffer.from(await response.arrayBuffer()))
      } catch (error) {
        // The terminal gets the reason. The page only learns that the function failed.
        console.error(`[api] ${file} could not run:`, error instanceof Error ? error.message : error)
        json(500, 'function-failed')
      }
    }
  }
  return {
    name: 'humanitylink-api',
    configureServer(server) { server.middlewares.use(middleware(server.config.root, server.config.mode, file => server.ssrLoadModule(file))) },
    configurePreviewServer(server) {
      // Preview has no module loader of its own, so one is started for the functions alone on the first call.
      const { root, mode } = server.config
      let loader: Promise<ViteDevServer> | undefined
      const load: Load = async file => (await (loader ??= createServer({
        root, mode, configFile: false, appType: 'custom', logLevel: 'error', cacheDir: 'node_modules/.vite-api',
        server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true },
      }))).ssrLoadModule(file)
      server.httpServer.once('close', () => { void loader?.then(started => started.close()) })
      server.middlewares.use(middleware(root, mode, load))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiRoutes(), licencePlugin()],
  // Discover every dependency at start so the dev server does not re-optimise and reload a page mid-test.
  server: { port: 5183, strictPort: true, warmup: { clientFiles: ['./src/main.tsx', './src/pages/*.tsx', './src/ui/**/*.tsx'] } },
  optimizeDeps: { entries: ['index.html', 'src/pages/*.tsx'] },
  // The first test in a file loads the whole map, which a busy computer needs more than the usual five seconds for.
  test: { testTimeout: 30_000, include: ['src/**/*.test.ts', 'api/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
