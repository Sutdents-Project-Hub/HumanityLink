import type { Capability, Need, Plan } from '../engine'
import type { OfferDetails } from './engine-api'
import { ships, speaks } from './give-draft'
import type { Line } from './view'

/**
 * Why help that somebody just described would not fill the gap they came for. The planner has already said that it does not.
 * This only looks for the most likely reason, so the person knows what to change.
 */
export function whyNot({ need, plan, wanted, capability, country, readyInDays, details, at }: {
  need: Need; plan: Plan; wanted: Capability; capability: Capability; country: string; readyInDays: number; details: OfferDetails; at: number
}): Line {
  const place = { city: need.place.city, cc: need.place.country }
  const slot = plan.missing.find(item => item.capability === wanted) ?? plan.slots.find(item => item.capability === wanted)
  if (capability !== wanted) return { key: 'give.misfit.kind', p: { caps: wanted } }
  if (capability === 'local-companion' && !details.vetted) return { key: 'give.misfit.vetted' }
  const travels = ships(capability) ? (details.reach ?? []).includes(need.place.country) : !!details.online
  if (!travels && (details.site ? details.site.siteId !== need.place.siteId || details.site.country !== need.place.country : country !== need.place.country || !ships(capability))) {
    return { key: ships(capability) ? 'give.misfit.reach' : 'give.misfit.place', p: place }
  }
  if (slot && at + readyInDays * 86_400_000 > slot.by) return { key: 'give.misfit.late' }
  const spoken = slot?.languages ?? slot?.learnerLanguages ?? []
  if (speaks(capability) && spoken.length && !spoken.some(code => details.languages.includes(code))) return { key: 'give.misfit.language', p: { langs: spoken.join() } }
  return { key: 'give.misfit.other' }
}
