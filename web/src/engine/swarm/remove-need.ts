import type { Run } from '../model'

/**
 * Takes back a need a person added. Its plan goes too, so what it held is free for the next need.
 * Other plans stay as they are. Its events keep their numbers, because later events count from them, but lose their content.
 */
export function removeNeed(run: Run, needId: string): Run {
  if (!run.world.needs.some(need => need.id === needId)) throw new Error('Unknown need')
  return {
    ...run, excluded: Object.fromEntries(Object.entries(run.excluded).filter(([id]) => id !== needId)),
    world: { ...run.world, needs: run.world.needs.filter(need => need.id !== needId) },
    plans: run.plans.filter(plan => plan.needId !== needId),
    events: run.events.map(event => event.taskId === needId ? { ...event, message: 'Removed by the person who asked.', data: {} } : event),
  }
}
