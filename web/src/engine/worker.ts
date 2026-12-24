import { worldSchema } from './model'
import { startRun } from './swarm/coordinator'

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  const start = performance.now()
  try {
    const run = startRun(worldSchema.parse(event.data))
    self.postMessage({ run, elapsedMs: performance.now() - start })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Planning failed' })
  }
})
