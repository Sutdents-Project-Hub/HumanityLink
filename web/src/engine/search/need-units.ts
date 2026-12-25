// No imports here: the page uses these lists directly, and everything else in the engine stays in the worker.

/** What a person can ask for. Adapters, converters, interpreters, receivers and companions follow from the plan. */
export const askable = ['laptop', 'teaching', 'room', 'screen', 'power', 'internet', 'home-help'] as const
/** What one unit means. The capability decides it, so neither a reader nor a person can mix units. */
export const needUnits = {
  laptop: 'laptops', teaching: 'learner places', room: 'rooms', screen: 'screens', power: 'site supply', internet: 'site connection', 'home-help': 'homes',
} as const satisfies Record<(typeof askable)[number], string>

/** Kinds of help people also name, and nobody adds: the plan works them out from the place, the group and the languages. */
export const followsPlan = ['local-companion', 'interpreter', 'plug-adapter', 'voltage-converter'] as const
type Askable = (typeof askable)[number]
/** What the words mention and neither the card nor a question uses. `found` holds the counts written beside a thing, `gear` a generator or a router that is wanted whatever the site has. `counts` are numbers and words nobody understood,
 * as they were typed. `like` is the kind of help a misspelled word was probably meant to be, and `unread` marks a noun that is not known. */
export interface Unused { items: { capability: Askable | (typeof followsPlan)[number]; found?: string[]; gear?: true }[]; counts: { value?: number; words: string; like?: Askable; unread?: true }[] }

type Card = { people: number | null; power: boolean | null; internet: boolean | null; items: { capability: Askable; quantity: number | null }[] }
export const isAskable = (capability: string): capability is Askable => (askable as readonly string[]).includes(capability)
/** What is still unused once the person has changed the card. While nothing is asked for yet, the open question already offers every kind. */
export function stillUnused({ items, counts }: Unused, card: Card): Unused {
  const settled = ({ capability, gear }: Unused['items'][number]) => isAskable(capability) &&
    (!card.items.length || card.items.some(item => item.capability === capability) || !gear && (capability === 'power' || capability === 'internet') && card[capability] !== null)
  return { items: items.filter(item => !settled(item)), counts: counts.filter(({ value, like, unread }) => unread ? !card.items.some(item => item.capability === like) : value === undefined || ![card.people, ...card.items.map(item => item.quantity)].includes(value)) }
}
/** A site has one supply, and a room or a screen is usually one. Learners are the people named. Laptops need a number. */
export const startingCount = (capability: Askable, people: number | null) => capability === 'laptop' ? null : capability === 'teaching' ? people : 1

/** A count kept as "5 + 3" is a sum that nobody has confirmed. */
export const sumOf = (words: string) => /^\d+(?: \+ \d+)+$/.test(words) ? words.split(' + ').reduce((sum, part) => sum + Number(part), 0) : undefined
