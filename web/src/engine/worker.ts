import { demoWorld } from '../data/fictional'
import type { Api, Reply, Request } from '../app/engine-api'
import {
  addNeed, addOffer, applyReply, checkMentions, confirmedNeed, confirmedOffer, createReply, DAY, formFields, formSchema, issueInvitation, keystone, needFormSchema, needIssuesSchema, needQuestions, suggestionsSchema,
  needQuotes, offerQuestionsSchema, personalDetails, readInvitation, readmitPartner, readNeed, readOfferDetails, recheckRun, refreshPlan, removeNeed, repairPlan, reportPartner, siteFacts, startRun, type World,
} from './index'
import { findWords } from './search/marks'

/** The demo world with every deadline moved so the scenario starts at `at`. */
function rebase(at: number): World {
  const offset = at - demoWorld.at
  return {
    ...demoWorld, at, needs: demoWorld.needs.map(need => ({
      ...need, slots: need.slots.map(slot => ({ ...slot, by: slot.by + offset })),
    })),
  }
}

/** The keys of filled boxes that a server says only the rules read. */
const namedKeys = (keys: unknown, filled: readonly string[]) => Array.isArray(keys) ? filled.filter(key => keys.includes(key)) : []

const api: { [K in keyof Api]: (...args: Parameters<Api[K]>) => ReturnType<Api[K]> } = {
  start: at => {
    const began = performance.now()
    const run = startRun(rebase(at))
    return { run, elapsedMs: performance.now() - began }
  },
  load: saved => recheckRun(saved, Date.now()),
  invite: (run, needId, partner, at, secret) => issueInvitation(run, needId, partner, at, at + 3 * DAY, secret),
  readInvite: (fragment, at) => {
    const body = readInvitation(fragment, at)
    const origins = Object.fromEntries(body.assignments.flatMap(item => {
      const offer = demoWorld.offers.find(entry => entry.id === item.offerId)
      return offer ? [[item.offerId, { zone: offer.from.zone, country: offer.from.country, city: offer.from.city }]] : []
    }))
    return { ...body, origins }
  },
  reply: (fragment, decision, at) => createReply(fragment, decision, at),
  apply: (run, reply, at, secret) => applyReply(run, reply, at, secret),
  refresh: (run, needId, at) => refreshPlan(run, needId, at),
  repair: (run, needId, at) => repairPlan(run, needId, at),
  readmit: (run, needId, partner, at) => readmitPartner(run, needId, partner, at),
  report: (run, needId, partner, action, at) => reportPartner(run, needId, partner, action, at),
  readOffer: text => { const { form, questions } = readOfferDetails(text); return { form, questions, personal: personalDetails(text).length > 0 } },
  // A model's answer is data. The engine's own schema decides whether it is usable.
  acceptOffer: (answer, text) => {
    const found = answer as { fields?: unknown; byRules?: unknown; questions?: unknown } | null
    const form = formSchema.parse(found?.fields)
    const [opened, own] = [offerQuestionsSchema.safeParse(found?.questions ?? []), readOfferDetails(text).questions]
    // The rules know why a box is empty. Where the model quotes words that say something else, the server does.
    const questions = formFields.filter(field => form[field] === null).map(field =>
      opened.data?.find(question => question.field === field) ?? own.find(question => question.field === field) ?? { field, code: 'missing' as const })
    return { form, questions, byRules: namedKeys(found?.byRules, formFields.filter(field => form[field] !== null)) }
  },
  addOffer: (run, form, details, at) => {
    const { online, ...stated } = details
    // The engine refuses equipment without a plug and a voltage range. A guess here would hide the very gap this product looks for.
    const offer = confirmedOffer(form, stated)
    return addOffer(run, offer.capability === 'teaching' && online ? { ...offer, remote: true, hours: online } : offer, at)
  },
  readNeed: (text, today) => {
    const reading = readNeed(text, { today })
    return { form: reading.form, issues: reading.issues, quotes: reading.quotes ?? needQuotes(text, reading, today), unused: reading.unused }
  },
  acceptNeed: (reading, text, today) => {
    const found = reading as { form?: unknown; issues?: unknown; quotes?: unknown } | null
    const form = needFormSchema.parse(found?.form)
    // What the words mention is worked out again here, so it does not depend on who read them.
    const { issues, unused } = checkMentions(text, form, needIssuesSchema.parse(found?.issues), today)
    // A quote is only shown when the person really wrote it. A value that comes without one gets the words the rules read it from.
    const quotes = Object.entries(found?.quotes ?? {}).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!findWords(text, entry[1]))
    const { items, ...fields } = form
    // The server may add kinds of help that only the model saw. They are offered, never filled in.
    const offered = suggestionsSchema.safeParse(found).data?.unused.items.flatMap(({ capability }) => capability && ![...items, ...unused.items].some(item => item.capability === capability) ? [capability] : []) ?? []
    const filled = [...Object.entries(fields).filter(([, value]) => value !== null && !(Array.isArray(value) && !value.length)).map(([field]) => field), ...items.map(item => `item:${item.capability}`)]
    return { form, issues, unused: { ...unused, items: [...unused.items, ...[...new Set(offered)].map(capability => ({ capability }))] }, quotes: { ...needQuotes(text, { form }, today), ...Object.fromEntries(quotes) }, byRules: namedKeys((reading as { byRules?: unknown } | null)?.byRules, filled) }
  },
  checkNeed: (form, issues, today) => ({ questions: needQuestions(form, issues, today), site: form.country ? siteFacts(form.country) : undefined }),
  siteFacts: country => siteFacts(country as Parameters<typeof siteFacts>[0]),
  addNeed: (run, form, id, at, weekends) => addNeed(run, confirmedNeed(form, run.world, { id, at, weekends }), at),
  removeNeed: (run, needId) => removeNeed(run, needId),
  keystone: (run, needId, at) => keystone(run, needId, at),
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
