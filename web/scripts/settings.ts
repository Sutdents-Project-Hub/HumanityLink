import { policy } from '../src/engine/knowledge/policy'

export const experimentSettings = {
  version: 4,
  seed: 20261224,
  worlds: 200,
  exactWorlds: 32,
  nodesPerSearch: policy.searchNodeLimit,
  bootstrapSamples: 2000,
  shardSize: 50,
  urgentAt: 4,
  unitOfCost: 'simulated cost units',
  timeZoneRuntime: 'Node Intl with IANA time-zone data',
  dropout: 'One organization selected from each method’s allocated partners using the same world seed and a stable ordering.',
  metrics: ['looksComplete', 'fullyMet', 'people', 'urgent', 'partnersPerNeed', 'costPerNeed', 'daysPerNeed', 'localShare',
    'restored', 'confirmedKept', 'piecesChanged', 'planningMs'],
  assumptions: [
    'Two to four needs, with overlapping capacities. Exact worlds have two needs and a bounded offer pool.',
    'One giver can combine offers from the same organization. Best per piece chooses one offer for each requested slot. Neither baseline generates hidden slots.',
    'The exact ceiling maximizes feasible needs, then urgent needs and then people served under the independent checker.',
    'Partners, cost and days divide by independently feasible plans; local share divides by their assigned pieces. Worlds with zero qualifying observations add zero to the denominator.',
    'The reported percentile interval resamples whole worlds with replacement. Paired deltas use the same resampled world indices.',
    'Audit failures and performance timing are tracked separately. Wall-clock timing is excluded from determinism checks.',
  ],
} as const
