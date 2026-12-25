import { useSyncExternalStore } from 'react'
import type { Event, NeedForm, OfferForm, Plan, Run } from '../engine'
import { buildFrames, firstLayout, repairFrames, type Epoch, type Frame } from './director'
import type { Decision, OfferDetails, Report } from './engine-api'
import { engine } from './engine-client'
import { currentInvites, type Invites } from './links'
import { isOwn, needById, nextLayout, ownPrefix, partnersOf, planFor, planSlots } from './view'

/**
 * Everything the app remembers: the planned run, which needs have been built, who was asked and which replay is showing.
 * Language is stored separately, so switching language never touches progress.
 */

/** The number goes up when an older saved run can no longer be continued. The page then says that it starts fresh. */
export const storageKey = 'humanitylink.state.v3'
const oldKeys = ['humanitylink.state.v1', 'humanitylink.state.v2']
const secretKey = 'humanitylink.coordinator.v1'
export const inboxKey = 'humanitylink.inbox.v1'

export interface Saved {
  v: 3
  run: Run
  built: Record<string, boolean>
  epochs: Record<string, Epoch[]>
  layout: Record<string, string[]>
  invites: Invites
  /** Requests people wrote here, in their own words. The words stay in this browser and never enter the run. */
  asks?: Record<string, Ask>
}
export interface Ask {
  text: string
  readBy?: string
  /** The built-in rules read some of the values too. */
  withRules?: true
  /** The card as it was confirmed, so a request can be changed without starting over. */
  form?: NeedForm
  weekends?: boolean | 'only'
}

export interface Playing { needId: string; frames: Frame[]; kind: Epoch['kind'] }

export interface State {
  phase: 'loading' | 'ready' | 'error'
  error?: string
  saved?: Saved
  playing?: Playing
  busy: boolean
  /** Set when saved progress existed but could not be opened, until the person has seen the message. */
  discarded: boolean
  planningMs?: number
  notice?: News
}
/** The last thing that happened, for the page it happened on. */
export type News =
  /** `again` means the yes came by a link that did not show the class hours, so the partner has to be asked once more. */
  | { kind: 'reply'; org: string; decision: 'accepted' | 'declined'; again?: boolean }
  | { kind: 'dates'; count: number }
  /** The plan was worked out again. `asking` means the person had just pressed "ask", so nobody has been asked yet. */
  | { kind: 'replanned'; needId: string; complete: boolean; asking?: boolean }
  | { kind: 'readmitted'; org: string }
  | { kind: 'error'; reason: string; needId?: string }

let state: State = { phase: 'loading', busy: false, discarded: false }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach(listener => listener()) }
export const getState = () => state
export function useStore<T>(select: (state: State) => T): T {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => select(state), () => select(state))
}

const now = (run?: Run) => Math.max(Date.now(), run?.world.at ?? 0)

/** Used when the browser does not let the page store anything. Links then work until the page closes. */
let sessionSecret: string | undefined
function coordinatorSecret() {
  try {
    const existing = localStorage.getItem(secretKey)
    if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing
  } catch { /* storage blocked */ }
  sessionSecret ??= [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('')
  try { localStorage.setItem(secretKey, sessionSecret) } catch { /* storage blocked */ }
  return sessionSecret
}

/** What this tab last wrote or read. Anything else in storage comes from another tab. */
let stored: string | undefined
function persist() {
  if (!state.saved) return
  stored = JSON.stringify(state.saved)
  try { localStorage.setItem(storageKey, stored) } catch { /* storage full or blocked: the demo still works in memory */ }
}

/** Takes over what another tab saved, for example after a partner answered there. */
function adopt() {
  if (!state.saved) return
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw || raw === stored) return
    const parsed = JSON.parse(raw) as Partial<Saved>
    if (!isSaved(parsed)) return
    stored = raw
    emit({ saved: parsed })
  } catch { /* storage blocked or written by something else: keep what this tab has */ }
}

function fresh(run: Run): Saved {
  const epochs: Record<string, Epoch[]> = {}
  for (const need of run.world.needs) {
    const seqs = run.events.filter(event => event.taskId === need.id).map(event => event.seq)
    epochs[need.id] = seqs.length ? [{ kind: 'build', from: Math.min(...seqs), to: Math.max(...seqs) }] : []
  }
  return { v: 3, run, built: {}, epochs, layout: {}, invites: {} }
}

const isStringArrays = (value: unknown): value is Record<string, string[]> =>
  typeof value === 'object' && value !== null && Object.values(value).every(item => Array.isArray(item) && item.every(entry => typeof entry === 'string'))

const isSaved = (value: Partial<Saved>): value is Saved =>
  value.v === 3 && !!value.epochs && !!value.built && isStringArrays(value.layout) && !!value.invites && !!value.run

/** A demo from an earlier day that nobody has touched starts again from today, so its dates lie ahead. */
const untouched = ({ run, built, asks }: Saved) => !Object.keys(built).length && !Object.keys(asks ?? {}).length
  && run.events.every(event => event.at === run.world.at) && new Date(run.world.at).toDateString() !== new Date().toDateString()

async function readSaved(): Promise<Saved | undefined> {
  let raw: string | null
  try {
    for (const key of oldKeys) if (localStorage.getItem(key)) { localStorage.removeItem(key); localStorage.removeItem(inboxKey); emit({ discarded: true }) }
    raw = localStorage.getItem(storageKey)
  } catch { return undefined }
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as Partial<Saved>
    if (!isSaved(parsed)) throw new Error('shape')
    const run = await engine.load(parsed.run)
    if (untouched({ ...parsed, run })) return undefined
    stored = raw
    return { ...parsed, run, invites: currentInvites(run, parsed.invites, Date.now()) }
  } catch {
    try { localStorage.removeItem(storageKey) } catch { /* nothing to clear */ }
    emit({ discarded: true })
    return undefined
  }
}

let started: Promise<void> | undefined
export function start(): Promise<void> {
  started ??= (async () => {
    try {
      const saved = await readSaved()
      if (saved) emit({ phase: 'ready', saved })
      else {
        const result = await engine.start(Math.floor(Date.now() / 60_000) * 60_000)
        emit({ phase: 'ready', saved: fresh(result.run), planningMs: result.elapsedMs })
        persist()
      }
      await processInbox()
    } catch (error) {
      started = undefined
      emit({ phase: 'error', error: error instanceof Error ? error.message : 'The planner could not start.' })
    }
  })()
  return started
}

export function retry() { started = undefined; emit({ phase: 'loading', error: undefined }); return start() }

function update(next: Partial<Saved>) {
  if (!state.saved) return
  const saved = { ...state.saved, ...next }
  // A link that the planner would refuse is not worth showing. The partner gets a new one.
  emit({ saved: { ...saved, invites: currentInvites(saved.run, saved.invites, Date.now()) } })
  persist()
}

export const understood = () => emit({ discarded: false })

/** Back to the first day of the demo. Requests written here go too. */
export async function reset() {
  try { localStorage.removeItem(storageKey); localStorage.removeItem(inboxKey) } catch { /* nothing to clear */ }
  await reopen()
}
function reopen() {
  started = undefined
  stored = undefined
  emit({ phase: 'loading', saved: undefined, playing: undefined, notice: undefined, discarded: false })
  return start()
}

export const eventsOf = (run: Run, needId: string, from = 0, to = Infinity): Event[] =>
  run.events.filter(event => event.taskId === needId && event.seq >= from && event.seq <= to)

/** Starts the first replay for a need. */
export function build(needId: string) {
  const saved = state.saved
  if (!saved) return
  const need = saved.run.world.needs.find(item => item.id === needId)
  const plan = planFor(saved.run, needId)
  const epoch = saved.epochs[needId]?.[0]
  if (!need || !plan || !epoch) return
  const { frames, layout } = buildFrames(saved.run, need, plan, eventsOf(saved.run, needId, epoch.from, epoch.to))
  update({ built: { ...saved.built, [needId]: true }, layout: { ...saved.layout, [needId]: layout } })
  emit({ playing: { needId, frames, kind: 'build' } })
}

/** Replays the latest change for a need. */
export function replay(needId: string) {
  const saved = state.saved
  if (!saved) return
  const need = saved.run.world.needs.find(item => item.id === needId)
  const plan = planFor(saved.run, needId)
  const epoch = saved.epochs[needId]?.at(-1)
  if (!need || !plan || !epoch) return
  const events = eventsOf(saved.run, needId, epoch.from, epoch.to)
  if (epoch.kind === 'build') {
    const { frames } = buildFrames(saved.run, need, plan, events)
    emit({ playing: { needId, frames, kind: 'build' } })
  } else if (epoch.before) {
    const { frames } = repairFrames(saved.run, need, epoch.before, plan, events, epoch.layoutBefore ?? saved.layout[needId] ?? firstLayout(plan), epoch.partner, epoch.offerOrg)
    emit({ playing: { needId, frames, kind: 'repair' } })
  }
}

/** Shows how a need gets solved. Somebody who presses before the planner is ready still gets the replay, a moment later. */
export function watch(needId: string) {
  if (!state.saved) { void start().then(() => { if (state.saved) watch(needId) }); return }
  if (state.saved.built[needId]) replay(needId)
  else build(needId)
}

export function clearNotice() { if (state.notice) emit({ notice: undefined }) }

export function stop() { emit({ playing: undefined }) }

/** Compares two runs and records a repair epoch for every need the change touched. */
function recordChanges(previous: Saved, run: Run, cause: { offerOrg?: string }, show?: string) {
  const epochs = { ...previous.epochs }
  const layout = { ...previous.layout }
  let playing: Playing | undefined
  for (const need of run.world.needs) {
    const events = run.events.filter(event => event.taskId === need.id && event.seq > previous.run.events.length)
    const removal = events.find(event => ['withdrawn', 'declined', 'delivery-failed'].includes(event.type))
    const replanned = events.some(event => event.type === 'replanned')
    const before = planFor(previous.run, need.id)
    const after = planFor(run, need.id)
    if (!before || !after || !replanned) continue
    const layoutBefore = layout[need.id] ?? firstLayout(after)
    const partner = removal?.data.partner
    const { frames, layout: next } = repairFrames(run, need, before, after, events, layoutBefore, partner, partner ? undefined : cause.offerOrg)
    layout[need.id] = next
    epochs[need.id] = [...(epochs[need.id] ?? []), { kind: 'repair', from: events[0].seq, to: events.at(-1)!.seq, before, partner, offerOrg: partner ? undefined : cause.offerOrg, layoutBefore }]
    if (need.id === show) playing = { needId: need.id, frames, kind: 'repair' }
  }
  return { epochs, layout, playing }
}

let queue: Promise<unknown> = Promise.resolve()
/** One tab at a time, where the browser can arrange that. */
const alone = <T>(task: () => Promise<T>): Promise<T> => navigator.locks ? navigator.locks.request('humanitylink', task) as Promise<T> : task()

/**
 * One change at a time. A button that is pressed twice counts once. Replies and new dates wait for their turn, so none gets lost.
 * `quiet` work leaves the last message where it is.
 */
function guarded<T>(task: () => Promise<T>, { waits = false, quiet = false, needId }: { waits?: boolean; quiet?: boolean; needId?: string } = {}): Promise<T | undefined> {
  if (state.busy && !waits) return Promise.resolve(undefined)
  const turn = queue.then(async () => {
    emit(quiet ? { busy: true } : { busy: true, notice: undefined })
    try { return await alone(() => { adopt(); return task() }) } catch (error) {
      emit({ notice: { kind: 'error', reason: error instanceof Error ? error.message : 'The operation failed.', needId } })
      return undefined
    } finally { emit({ busy: false }) }
  })
  queue = turn
  return turn
}

/** Keeps the new run, remembers what changed for the replay, and starts that replay on the page of `show`. */
function commit(saved: Saved, run: Run, cause: { offerOrg?: string } = {}, show?: string, more: Partial<Saved> = {}) {
  const { epochs, layout, playing } = recordChanges(saved, run, cause, show)
  update({ run, epochs, layout, ...more })
  if (playing) emit({ playing })
}

const team = (run: Run, needId: string) => planFor(run, needId)?.pieces.map(piece => `${piece.slotId}|${piece.offerId}|${piece.quantity}`).sort().join()

/**
 * Creates one private link per partner whose pieces are still only proposed. Dates are counted from today first. If that
 * leaves a gap or brings in somebody else, the person sees the new plan before anybody is asked.
 */
export function ask(needId: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved || !planFor(saved.run, needId)) return
    const at = now(saved.run)
    let current = await engine.refresh(saved.run, needId, at)
    const again = current.events.length !== saved.run.events.length
    if (again) {
      commit(saved, current)
      const complete = !!planFor(current, needId)?.complete
      if (!complete || team(current, needId) !== team(saved.run, needId)) { emit({ notice: { kind: 'replanned', needId, complete, asking: true } }); return }
    }
    const invites = { ...(state.saved!.invites[needId] ?? {}) }
    const secret = coordinatorSecret()
    for (const partner of partnersOf(current, planFor(current, needId)!)) {
      if (partner.status !== 'proposed' || invites[partner.org]) continue
      const issued = await engine.invite(current, needId, partner.org, at, secret)
      current = issued.run
      invites[partner.org] = issued.fragment
    }
    update({ run: current, invites: { ...state.saved!.invites, [needId]: invites } })
  }, { needId })
}

const dayAt = (at: number, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(at)

/**
 * Getting ready starts when a partner is asked, so a date that was worked out yesterday no longer holds. Somebody who comes
 * back on another day gets new dates. The planner leaves pieces alone while their partner still has an open link.
 */
export function refreshDates(needId: string) {
  const saved = state.saved
  const plan = saved && planFor(saved.run, needId)
  const zone = saved && needById(saved.run, needId)?.place.zone
  if (!plan || !zone || !plan.pieces.some(piece => piece.status === 'proposed' && dayAt(piece.plannedAt, zone) !== dayAt(Date.now(), zone))) return
  void guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const next = await engine.refresh(saved.run, needId, now(saved.run))
    if (next.events.length === saved.run.events.length) { update({}); return }
    const count = next.events.slice(saved.run.events.length).find(event => event.type === 'replanned' && event.taskId === needId)?.data.redatedCount ?? 0
    commit(saved, next)
    const complete = !!planFor(next, needId)?.complete
    if (!complete) emit({ notice: { kind: 'replanned', needId, complete } })
    else if (count) emit({ notice: { kind: 'dates', count } })
  }, { waits: true, quiet: true, needId })
}

/** Works the plan out again on request, for example after the planner refused to ask or to accept. */
export function planAgain(needId: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const next = await engine.repair(saved.run, needId, now(saved.run))
    commit(saved, next, {}, needId)
    const complete = !!planFor(next, needId)?.complete
    emit({ notice: { kind: 'replanned', needId, complete } })
    return complete
  }, { needId })
}

/** Lets a partner who said no or dropped out be asked again. */
export function readmit(needId: string, org: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const wasOpen = !planFor(saved.run, needId)?.complete
    const next = await engine.readmit(saved.run, needId, org, now(saved.run))
    commit(saved, next, {}, needId)
    const back = wasOpen && !!planFor(next, needId)?.complete
    if (!back) emit({ notice: { kind: 'readmitted', org } })
    return back
  }, { needId })
}

async function take(text: string) {
  const saved = state.saved
  if (!saved) return
  const fragment = text.includes('#reply=') ? text.slice(text.indexOf('#reply=')) : text.trim().startsWith('reply=') ? `#${text.trim()}` : text.trim()
  const next = await engine.apply(saved.run, fragment, now(saved.run), coordinatorSecret())
  const event = next.events.slice(saved.run.events.length).find(item => item.type === 'accepted' || item.type === 'declined')
  commit(saved, next, {}, event?.taskId)
  if (event) {
    const plan = planFor(next, event.taskId)
    const again = event.type === 'accepted' && !!plan && partnersOf(next, plan).some(partner => partner.org === event.data.partner && !!partner.moved)
    emit({ notice: { kind: 'reply', org: event.data.partner ?? '', decision: event.type === 'accepted' ? 'accepted' : 'declined', again } })
  }
  return event?.taskId
}

export const applyReply = (text: string, needId?: string) => guarded(() => take(text), { waits: true, needId })

export function report(needId: string, org: string, action: Report) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    commit(saved, await engine.report(saved.run, needId, org, action, now(saved.run)), {}, needId)
    return true
  }, { needId })
}

export function offer(form: OfferForm, details: OfferDetails) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const next = await engine.addOffer(saved.run, form, details, now(saved.run))
    // Somebody who just finished a plan has seen it, so it opens as a plan and not as a request.
    const finished = next.plans.filter(plan => plan.complete && !planFor(saved.run, plan.needId)?.complete).map(plan => plan.needId)
    commit(saved, next, { offerOrg: details.org }, undefined, { built: { ...saved.built, ...Object.fromEntries(finished.map(id => [id, true])) } })
    return { before: saved.run, after: next }
  })
}

const without = <T>(record: Record<string, T>, id: string) => Object.fromEntries(Object.entries(record).filter(([key]) => key !== id))
const forgotten = (saved: Saved, needId: string) => ({
  built: without(saved.built, needId), epochs: without(saved.epochs, needId), layout: without(saved.layout, needId),
  invites: without(saved.invites, needId), asks: without(saved.asks ?? {}, needId),
})

/**
 * Adds a request the person has confirmed and plans it. Other plans stay as they are. Resolves to the new need's id.
 * A changed request takes the place of the old one, whose help is free again before the search starts.
 */
export function addOwnNeed(form: NeedForm, ask: Ask, weekends: NonNullable<Ask['weekends']> = false, replaces?: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return undefined
    const id = `${ownPrefix}${Date.now().toString(36)}`
    const old = replaces && needById(saved.run, replaces) ? replaces : undefined
    const base: Saved = old ? { ...saved, ...forgotten(saved, old), run: await engine.removeNeed(saved.run, old) } : saved
    const run = await engine.addNeed(base.run, form, id, now(base.run), weekends)
    const changes = recordChanges(base, run, {})
    const seqs = run.events.filter(event => event.taskId === id).map(event => event.seq)
    if (old && state.playing?.needId === old) emit({ playing: undefined })
    update({
      ...base, run, layout: changes.layout, asks: { ...base.asks, [id]: { ...ask, form, weekends } },
      epochs: { ...changes.epochs, [id]: [{ kind: 'build', from: Math.min(...seqs), to: Math.max(...seqs) }] },
    })
    return id
  })
}

/** Takes back a request written here, with its plan, its links and the words. */
export function deleteOwnNeed(needId: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved || !isOwn(needId)) return undefined
    const run = await engine.removeNeed(saved.run, needId)
    if (state.playing?.needId === needId) emit({ playing: undefined })
    update({ run, ...forgotten(saved, needId) })
    return true
  })
}

/** Partner pages in this browser leave replies here; the planner picks them up. Each reply is taken once, whichever tab gets there first. */
async function processInbox() {
  const waiting = () => { try { return JSON.parse(localStorage.getItem(inboxKey) ?? '[]') as string[] } catch { return [] } }
  if (!waiting().length || !state.saved) return
  await guarded(async () => {
    const replies = waiting()
    try { localStorage.removeItem(inboxKey) } catch { /* keep going */ }
    let refused: unknown
    for (const reply of replies) try { await take(reply) } catch (error) { refused = error }
    if (refused) throw refused
  }, { waits: true })
}

export function watchInbox() {
  const handler = (event: StorageEvent) => {
    if (event.key === inboxKey && event.newValue) void processInbox()
    // Another tab went on with the same demo, or started it over.
    if (event.key === storageKey && event.newValue) void guarded(async () => undefined, { waits: true, quiet: true })
    if (event.key === storageKey && !event.newValue && state.saved) void reopen()
  }
  window.addEventListener('storage', handler)
  void started?.then(processInbox)
  return () => window.removeEventListener('storage', handler)
}

/** What the page shows when nothing is being replayed. */
export function restSlots(saved: Saved, needId: string) {
  const plan = planFor(saved.run, needId)
  if (!plan) return []
  const repaired = (saved.epochs[needId] ?? []).some(epoch => epoch.kind === 'repair')
  if (!saved.built[needId]) {
    const asked = { ...plan, slots: plan.slots.filter(slot => slot.origin === 'asked'), pieces: [] as Plan['pieces'] }
    return planSlots(saved.run, asked, firstLayout(plan))
  }
  const lost = repaired ? new Set(plan.missing.map(slot => slot.id)) : new Set<string>()
  return planSlots(saved.run, plan, nextLayout(saved.layout[needId] ?? firstLayout(plan), plan), lost)
}

/** The whole plan as a picture, whether or not the person has watched it being built. */
export const planPicture = (saved: Saved, needId: string) => restSlots(saved.built[needId] ? saved : { ...saved, built: { ...saved.built, [needId]: true } }, needId)

export const orgsIn = (saved: Saved, needId: string) => {
  const plan = planFor(saved.run, needId)
  return plan ? partnersOf(saved.run, plan).map(partner => partner.org) : []
}
export type { Decision }
