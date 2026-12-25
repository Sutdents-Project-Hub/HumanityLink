import type { Score } from './model-run'

export interface Run { at: string; model: string; effort: string; version: string; instructions: string }
export interface Result { rules: Score; joined: Score; calls: number; noAnswer: number; usd?: number }
type Kept = Run & Result
/** One reader's part of bench/results/model-reading.json. */
export interface ModelRecord {
  /** The latest live run of each set. */
  current: Record<string, Kept>
  /** The first run of each set that was new when it was read. Never replaced. */
  firstRun: Record<string, Kept>
  /** Live runs that a later one took the place of, oldest first, each with the version of the reader that gave it. */
  earlier: (Kept & { set: string })[]
  /** Anything else that was measured, such as stored answers read again. It is never touched. */
  [other: string]: unknown
}

/** Adds a run. Nothing that was measured before is lost: what it replaces moves to `earlier`. */
export function keep(saved: Partial<ModelRecord> | undefined, run: Run, sets: Record<string, Result>, neverTuned: readonly string[]): ModelRecord {
  const added = Object.fromEntries(Object.entries(sets).map(([set, result]) => [set, { ...run, ...result }]))
  const replaced = Object.keys(added).flatMap(set => saved?.current?.[set] ? [{ set, ...saved.current[set] }] : [])
  const first = Object.fromEntries(Object.entries(added).filter(([set]) => neverTuned.includes(set)))
  return { ...saved, current: { ...saved?.current, ...added }, firstRun: { ...first, ...saved?.firstRun }, earlier: [...saved?.earlier ?? [], ...replaced] }
}
