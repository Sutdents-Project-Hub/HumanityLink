import type { Api, Op, Reply } from './engine-api'

let worker: Worker | undefined
let counter = 0
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()

function start() {
  const created = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' })
  created.addEventListener('message', (event: MessageEvent<Reply>) => {
    const entry = pending.get(event.data.id)
    if (!entry) return
    pending.delete(event.data.id)
    if (event.data.ok) entry.resolve(event.data.value)
    else entry.reject(new Error(event.data.error))
  })
  created.addEventListener('error', event => {
    const error = new Error(event.message || 'The planner could not start.')
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
    created.terminate()
    if (worker === created) worker = undefined
  })
  return created
}

function call<K extends Op>(op: K, ...args: Parameters<Api[K]>): Promise<ReturnType<Api[K]>> {
  worker ??= start()
  const id = ++counter
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: value => resolve(value as ReturnType<Api[K]>), reject })
    worker!.postMessage({ id, op, args })
  })
}

/** Async mirror of the planner API. The planner runs in a worker, so the page never waits on a search. */
export const engine: { [K in Op]: (...args: Parameters<Api[K]>) => Promise<ReturnType<Api[K]>> } = {
  start: (...args) => call('start', ...args),
  load: (...args) => call('load', ...args),
  invite: (...args) => call('invite', ...args),
  readInvite: (...args) => call('readInvite', ...args),
  reply: (...args) => call('reply', ...args),
  apply: (...args) => call('apply', ...args),
  refresh: (...args) => call('refresh', ...args),
  repair: (...args) => call('repair', ...args),
  readmit: (...args) => call('readmit', ...args),
  report: (...args) => call('report', ...args),
  readOffer: (...args) => call('readOffer', ...args),
  acceptOffer: (...args) => call('acceptOffer', ...args),
  addOffer: (...args) => call('addOffer', ...args),
  readNeed: (...args) => call('readNeed', ...args),
  acceptNeed: (...args) => call('acceptNeed', ...args),
  checkNeed: (...args) => call('checkNeed', ...args),
  siteFacts: (...args) => call('siteFacts', ...args),
  addNeed: (...args) => call('addNeed', ...args),
  removeNeed: (...args) => call('removeNeed', ...args),
  keystone: (...args) => call('keystone', ...args),
}
