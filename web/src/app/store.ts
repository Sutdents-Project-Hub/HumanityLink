import { useSyncExternalStore } from 'react'
import type { Event, OfferForm, Plan, Run } from '../engine'
import { buildFrames, firstLayout, repairFrames, type Epoch, type Frame } from './director'
import type { Decision, OfferDetails, Report } from './engine-api'
import { engine } from './engine-client'
import { partnersOf, planFor, planSlots } from './view'

/**
 * Everything the app remembers: the planned run, which needs have been built, who was asked and which replay is showing.
 * Language is stored separately, so switching language never touches progress.
 */

const storageKey = 'humanitylink.state.v2'
const secretKey = 'humanitylink.coordinator.v1'
export const inboxKey = 'humanitylink.inbox.v1'

export interface Saved {
  v: 2
  run: Run
  built: Record<string, boolean>
  epochs: Record<string, Epoch[]>
  layout: Record<string, string[]>
  invites: Record<string, Record<string, string>>
}

export interface Playing { needId: string; frames: Frame[]; kind: Epoch['kind'] }

export interface State {
  phase: 'loading' | 'ready' | 'error'
  error?: string
  saved?: Saved
  playing?: Playing
  busy: boolean
  /** Set when saved progress existed but could not be read. */
  discarded: boolean
  planningMs?: number
  notice?: { kind: 'reply'; org: string; decision: 'accepted' | 'declined' } | { kind: 'error'; reason: string }
}

let state: State = { phase: 'loading', busy: false, discarded: false }
const listeners = new Set<() => void>()
const emit = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach(listener => listener()) }
export const getState = () => state
export function useStore<T>(select: (state: State) => T): T {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener) }, () => select(state), () => select(state))
}

const now = (run?: Run) => Math.max(Date.now(), run?.world.at ?? 0)

function coordinatorSecret() {
  const existing = localStorage.getItem(secretKey)
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing
  const secret = [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('')
  localStorage.setItem(secretKey, secret)
  return secret
}

let saveTimer: ReturnType<typeof setTimeout> | undefined
function persist() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    if (!state.saved) return
    try { localStorage.setItem(storageKey, JSON.stringify(state.saved)) } catch { /* storage full or blocked: the demo still works in memory */ }
  }, 150)
}

function fresh(run: Run): Saved {
  const epochs: Record<string, Epoch[]> = {}
  for (const need of run.world.needs) {
    const seqs = run.events.filter(event => event.taskId === need.id).map(event => event.seq)
    epochs[need.id] = seqs.length ? [{ kind: 'build', from: Math.min(...seqs), to: Math.max(...seqs) }] : []
  }
  return { v: 2, run, built: {}, epochs, layout: {}, invites: {} }
}

const isStringArrays = (value: unknown): value is Record<string, string[]> =>
  typeof value === 'object' && value !== null && Object.values(value).every(item => Array.isArray(item) && item.every(entry => typeof entry === 'string'))

async function readSaved(): Promise<Saved | undefined> {
  let raw: string | null
  try { raw = localStorage.getItem(storageKey) } catch { return undefined }
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as Partial<Saved>
    if (parsed.v !== 2 || !parsed.epochs || !parsed.built || !isStringArrays(parsed.layout) || !parsed.invites) throw new Error('shape')
    const run = await engine.load(parsed.run)
    return { ...(parsed as Saved), run }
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
  emit({ saved: { ...state.saved, ...next } })
  persist()
}

export async function reset() {
  clearTimeout(saveTimer)
  try { localStorage.removeItem(storageKey); localStorage.removeItem(inboxKey) } catch { /* nothing to clear */ }
  started = undefined
  emit({ phase: 'loading', saved: undefined, playing: undefined, discarded: false })
  await start()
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

async function guarded<T>(task: () => Promise<T>): Promise<T | undefined> {
  if (state.busy) return undefined
  emit({ busy: true, notice: undefined })
  try { return await task() } catch (error) {
    emit({ notice: { kind: 'error', reason: error instanceof Error ? error.message : 'The operation failed.' } })
    return undefined
  } finally { emit({ busy: false }) }
}

/** Creates one private link per partner whose pieces are still only proposed. */
export function ask(needId: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    let current = saved.run
    const invites = { ...(saved.invites[needId] ?? {}) }
    const plan = planFor(current, needId)
    if (!plan) return
    const secret = coordinatorSecret()
    for (const partner of partnersOf(current, plan)) {
      if (partner.status !== 'proposed') continue
      const issued = await engine.invite(current, needId, partner.org, now(current), secret)
      current = issued.run
      invites[partner.org] = issued.fragment
    }
    update({ run: current, invites: { ...saved.invites, [needId]: invites } })
  })
}

export function applyReply(text: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const fragment = text.includes('#reply=') ? text.slice(text.indexOf('#reply=')) : text.trim().startsWith('reply=') ? `#${text.trim()}` : text.trim()
    const next = await engine.apply(saved.run, fragment, now(saved.run), coordinatorSecret())
    const added = next.events.slice(saved.run.events.length)
    const event = added.find(item => item.type === 'accepted' || item.type === 'declined')
    const needId = event?.taskId
    const changes = recordChanges(saved, next, {}, needId)
    update({ run: next, epochs: changes.epochs, layout: changes.layout })
    if (changes.playing) emit({ playing: changes.playing })
    if (event) emit({ notice: { kind: 'reply', org: event.data.partner ?? '', decision: event.type === 'accepted' ? 'accepted' : 'declined' } })
    return needId
  })
}

export function report(needId: string, org: string, action: Report) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const next = await engine.report(saved.run, needId, org, action, now(saved.run))
    const changes = recordChanges(saved, next, {}, needId)
    update({ run: next, epochs: changes.epochs, layout: changes.layout })
    if (changes.playing) emit({ playing: changes.playing })
    return true
  })
}

export function offer(form: OfferForm, details: OfferDetails, forNeed?: string) {
  return guarded(async () => {
    const saved = state.saved
    if (!saved) return
    const next = await engine.addOffer(saved.run, form, details, now(saved.run))
    const changes = recordChanges(saved, next, { offerOrg: details.org }, forNeed)
    update({ run: next, epochs: changes.epochs, layout: changes.layout })
    if (changes.playing) emit({ playing: changes.playing })
    return { before: saved.run, after: next }
  })
}

export async function readReplies() { return processInbox() }

/** Partner pages in this browser leave replies here; the planner picks them up. */
async function processInbox() {
  let items: string[]
  try { items = JSON.parse(localStorage.getItem(inboxKey) ?? '[]') as string[] } catch { items = [] }
  if (!items.length || !state.saved) return
  try { localStorage.removeItem(inboxKey) } catch { /* keep going */ }
  for (const reply of items) await applyReply(reply)
}

export function watchInbox() {
  const handler = (event: StorageEvent) => { if (event.key === inboxKey && event.newValue) void processInbox() }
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
  return planSlots(saved.run, plan, saved.layout[needId] ?? firstLayout(plan), lost)
}

export const orgsIn = (saved: Saved, needId: string) => {
  const plan = planFor(saved.run, needId)
  return plan ? partnersOf(saved.run, plan).map(partner => partner.org) : []
}
export type { Decision }
