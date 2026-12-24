import { policy } from '../src/engine/knowledge/policy'

export const experimentSettings = {
  version: 5,
  seed: 20261224,
  worlds: 200,
  exactWorlds: 32,
  nodesPerSearch: policy.searchNodeLimit,
  triesPerPlan: policy.maxPasses,
  bootstrapSamples: 2000,
  shardSize: 50,
  urgentAt: 4,
  unitOfCost: 'simulated cost units',
  timeZoneRuntime: 'Node Intl with IANA time-zone data',
  dropout: 'One organization selected from each method’s allocated partners using the same world seed and a stable ordering.',
  metrics: ['looksComplete', 'fullyMet', 'people', 'urgent', 'partnersPerNeed', 'costPerNeed', 'daysPerNeed', 'localShare',
    'restored', 'confirmedKept', 'piecesChanged', 'planningMs', 'finishedHit'],
  assumptions: [
    'Two to four needs, with overlapping capacities. Exact worlds have two needs and a bounded offer pool.',
    'One giver can combine offers from the same organization. Best per piece chooses one offer for each requested slot. Neither baseline generates hidden slots.',
    'Classes fall on weekdays at the site. A remote class needs power, a connection and a screen there. Rooms, home visits and local companions must be at the same site. The checker applies these rules to every method.',
    'Before the dropout, the remaining partners of every finished plan count as confirmed. Every method may ask them for more, and none may change what they confirmed.',
    'Finished hit counts the finished plans that lost the partner, per world. Restored counts how many of those are finished again, per world. Restored is a count and not a rate.',
    'The exact ceiling maximizes feasible needs, then urgent needs and then people served under the independent checker.',
    'Partners, cost and days divide by independently feasible plans; local share divides by their assigned pieces. Days are calendar days at the site. Worlds with zero qualifying observations add zero to the denominator.',
    'The reported percentile interval resamples whole worlds with replacement. Paired deltas use the same resampled world indices.',
    'Audit failures and performance timing are tracked separately. Wall-clock timing is excluded from determinism checks.',
  ],
} as const
