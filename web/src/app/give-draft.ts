import type { Capability } from '../engine'

/** Words that turned out to be an offer, handed from the ask page to the give page once. */
let words = ''
export const fromOffer = (text: string) => { words = text }
export const handedOver = () => words
export const clearHandedOver = () => { words = '' }

/** Goods can cross a border. Everything else is given where it is, or online. */
export const ships = (capability: Capability | null) => capability !== null && ['laptop', 'screen', 'plug-adapter', 'voltage-converter'].includes(capability)
/** Help from people, where the language matters. */
export const speaks = (capability: Capability | null) => capability !== null && ['teaching', 'interpreter', 'local-companion', 'home-help'].includes(capability)
/** One is the normal amount for a place, a person or a connection, so nobody has to type it. */
export const single = (capability: Capability | null) => capability !== null && !ships(capability) && capability !== 'teaching'

/** Things the offer form cannot hold, pre-chosen from the words. The person sees each choice and can change it. */
export const saysAbroad = (text: string) => /\b(?:abroad|overseas|worldwide|anywhere|international(?:ly)?|other countr(?:y|ies))\b|國外|海外|其他國家|跨國|世界各地/i.test(text)
export const saysOnline = (text: string) => /\b(?:online|remote(?:ly)?|video call)\b|線上|遠端|遠距|視訊/i.test(text)
