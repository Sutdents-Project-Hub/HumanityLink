import type { Capability, OfferDoubt, OfferField, OfferQuestion } from '../engine'
import type { I18n, TKey } from '../i18n'

/** An empty box on the offer form. The reason is missing when the person emptied it or a model left it blank. */
export type OpenBox = Pick<OfferQuestion, 'field'> & Partial<OfferQuestion>

/** One question per reason. `{found}` is what the person wrote. A reason that is not listed gets the plain question for its field. */
const reasons: Partial<Record<OfferDoubt, Partial<Record<OfferField | 'any', TKey>>>> = {
  several: { any: 'give.ask.several' },
  approximate: { quantity: 'give.ask.approximate', readyInDays: 'give.ask.approximate.days' },
  unclear: { any: 'give.ask.unclear' },
  'out-of-range': { quantity: 'give.ask.range', readyInDays: 'give.ask.range.days' },
  destination: { country: 'give.ask.destination' },
  unsupported: { country: 'give.ask.unsupported' },
}
/** The whole sentence is a request, so the page offers to move it instead of asking about single boxes. */
export const notAnOffer: OfferDoubt = 'not-an-offer'

/** What a model takes unknown words for: a kind of help, and the number written in front of them. */
export const guessText = ({ cap }: I18n, [kind, count]: string[]) => cap(kind) + (count ? ` (${count})` : '')

export function questionText(i18n: I18n, { field, code, found = [] }: OpenBox, capability: Capability | null): string {
  const { t, fmt, capTitle } = i18n
  if (code === 'perhaps' && field === 'capability' && found.length) return t('give.ask.perhaps', { found: guessText(i18n, found) })
  const plain = t(field === 'quantity' && capability === 'teaching' ? 'give.ask.quantity.teaching' : `give.ask.${field}` as TKey)
  const key = code ? reasons[code]?.[field] ?? reasons[code]?.any : undefined
  if (!key) return plain
  const words = found.map(item =>
    field === 'country' && /^[A-Z]{3}$/.test(item) ? fmt.country(item)
      : field === 'capability' && /^[a-z-]+$/.test(item) ? capTitle(item)
        : field === 'readyInDays' && /^\d+$/.test(item) ? t('unit.days', { n: Number(item) }) : item)
  // Without the person's own words these sentences would point at nothing.
  if (!words.length && key.match(/several|approximate|unclear|destination|unsupported/)) return plain
  return t(key, { found: fmt.list(words) })
}
