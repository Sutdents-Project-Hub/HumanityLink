import { fictionalWorld } from '../data/fictional'
import type { Api, Reply, Request } from '../app/engine-api'
import {
  addOffer, applyReply, confirmedOffer, createReply, DAY, formSchema, issueInvitation, places, readInvitation, readOffer, reportPartner, runSchema, startRun,
  type World,
} from './index'

/** The demo world with every deadline moved so the scenario starts at `at`. */
function rebase(at: number): World {
  const offset = at - fictionalWorld.at
  return {
    ...fictionalWorld, at, needs: fictionalWorld.needs.map(need => ({
      ...need, slots: need.slots.map(slot => ({ ...slot, by: slot.by + offset })),
    })),
  }
}

const api: { [K in keyof Api]: (...args: Parameters<Api[K]>) => ReturnType<Api[K]> } = {
  start: at => {
    const began = performance.now()
    const run = startRun(rebase(at))
    return { run, elapsedMs: performance.now() - began }
  },
  load: saved => runSchema.parse(saved),
  invite: (run, needId, partner, at, secret) => issueInvitation(run, needId, partner, at, at + 3 * DAY, secret),
  readInvite: (fragment, at) => {
    const body = readInvitation(fragment, at)
    const origins = Object.fromEntries(body.assignments.flatMap(item => {
      const offer = fictionalWorld.offers.find(entry => entry.id === item.offerId)
      return offer ? [[item.offerId, { zone: offer.from.zone, country: offer.from.country, city: offer.from.city }]] : []
    }))
    return { ...body, origins }
  },
  reply: (fragment, decision, at) => createReply(fragment, decision, at),
  apply: (run, reply, at, secret) => applyReply(run, reply, at, secret),
  report: (run, needId, partner, action, at) => reportPartner(run, needId, partner, action, at),
  readOffer: text => readOffer(text),
  // A model's answer is data. The engine's own schema decides whether it is usable.
  checkForm: form => formSchema.parse(form),
  addOffer: (run, form, details, at) => {
    // Laptops need electrical specifications. Unless the giver stated them, assume the country's usual plug and a wide input range.
    const home = form.country ? places[form.country] : undefined
    const filled = { ...details, plug: details.plug ?? home?.plugs[0], minVoltage: details.minVoltage ?? 100, maxVoltage: details.maxVoltage ?? 240 }
    return addOffer(run, confirmedOffer(form, filled), at)
  },
}

self.addEventListener('message', (event: MessageEvent<Request>) => {
  const { id, op, args } = event.data
  try {
    const value = (api[op] as (...input: unknown[]) => unknown)(...args)
    const reply: Reply = { id, ok: true, value }
    self.postMessage(reply)
  } catch (error) {
    const reply: Reply = { id, ok: false, error: error instanceof Error ? error.message : 'The operation failed.' }
    self.postMessage(reply)
  }
})
