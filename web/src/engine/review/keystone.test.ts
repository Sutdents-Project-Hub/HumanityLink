import { expect, test } from 'vitest'
import { fictionalWorld } from '../../data/fictional'
import { dropExamples } from '../../data/examples'
import { keystone, reportPartner, startRun } from '..'

const run = startRun(fictionalWorld)

test('names the one piece that would finish a plan, and what waits for it', () => {
  const after = reportPartner(run, 'school', dropExamples.school[1], 'withdrawn', run.world.at)
  const found = keystone(after, 'school', run.world.at)!
  expect(found.completes).toBe(true)
  expect(found.needed.map(item => item.capability)).toEqual(['local-companion'])
  expect(found.held).toContain('teaching')
  expect(found.held).not.toContain('local-companion')
})

test('has nothing to say about a finished plan', () => {
  expect(keystone(run, 'school', run.world.at)).toBeUndefined()
  expect(() => keystone(run, 'nobody', run.world.at)).toThrow('Unknown need')
})
