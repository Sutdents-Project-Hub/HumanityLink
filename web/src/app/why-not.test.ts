import { describe, expect, it } from 'vitest'
import { dropExamples } from '../data/examples'
import { fictionalWorld } from '../data/fictional'
import { addOffer, confirmedOffer, reportPartner, startRun, type Capability, type OfferForm } from '../engine'
import type { OfferDetails } from './engine-api'
import { planFor } from './view'
import { whyNot } from './why-not'

const start = startRun(fictionalWorld)
const run = reportPartner(start, 'school', dropExamples.school[1], 'withdrawn', start.world.at)
const need = run.world.needs.find(item => item.id === 'school')!
const plan = planFor(run, 'school')!
const site = need.place
const good = { id: 'test-group', org: 'Test group', languages: ['tum', 'en'], vetted: true, site, reach: [] } as OfferDetails
const why = (details: Partial<OfferDetails>, more: { capability?: Capability; wanted?: Capability; country?: string; readyInDays?: number } = {}) => {
  const all = { ...good, ...details }
  const { wanted = 'local-companion', capability = wanted, country = need.place.country, readyInDays = 1 } = more
  return whyNot({ need, plan, wanted, capability, country, readyInDays, details: all, at: run.world.at }).key
}

describe('why described help does not fill the gap', () => {
  it('names the thing to change', () => {
    expect(plan.missing.map(slot => slot.capability)).toContain('local-companion')
    expect(why({}, { capability: 'interpreter' })).toBe('give.misfit.kind')
    expect(why({ vetted: false })).toBe('give.misfit.vetted')
    expect(why({ site: { ...site, country: 'KE', siteId: 'kisumu' } }, { country: 'KE' })).toBe('give.misfit.place')
    expect(why({}, { readyInDays: 60 })).toBe('give.misfit.late')
    expect(why({ languages: ['fr'] }, { wanted: 'interpreter' })).toBe('give.misfit.language')
  })

  it('is only asked when the planner has already said no, and a person who fits is taken', () => {
    const form = { capability: 'local-companion', country: need.place.country, quantity: 1, readyInDays: 1 } as OfferForm
    const taken = addOffer(run, confirmedOffer(form, good), run.world.at)
    expect(planFor(taken, 'school')!.complete).toBe(true)
  })
})
