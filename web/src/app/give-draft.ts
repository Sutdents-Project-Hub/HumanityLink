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

const across = String.raw`(?:\babroad\b|\boverseas\b|\bworldwide\b|\banywhere\b|\binternational(?:ly)?\b|\bother countr(?:y|ies)\b|國外|海外|其他國家|跨國|世界各地)`
const sending = String.raw`(?:\b(?:ships?|shipping|sends?|sending|deliver(?:s|ing|y)?|mail(?:s|ing)?|post(?:s|ing)?)\b|寄送?|運送?|配送|送到)`
const distance = String.raw`(?:\b(?:online|remote(?:ly)?|video calls?)\b|線上|遠端|遠距|視訊)`
const teaching = String.raw`(?:\b(?:teach(?:es|ing)?|tutor(?:s|ing)?|lessons?|classes?)\b|教(?:學|課)?|上課|課程)`
const gap = String.raw`[^,，.;。；!?！？]{0,20}`
const near = (first: string, second: string) => new RegExp(`${first}${gap}${second}|${second}${gap}${first}`, 'iu')
const shipping = near(sending, across)
const lessonsOnline = near(teaching, distance)
const localOnly = /\b(?:domestic|local)(?: shipping| delivery)? only\b|\bonly (?:ship|deliver|send) (?:locally|domestically)\b|(?:僅|只)(?:限|在|寄|送)?(?:本地|當地|國內|境內)/iu
const inPersonOnly = /\b(?:in[- ]person only|only (?:teach|tutor) in person)\b|(?:只|僅)(?:能|限)?(?:到場|到現場|現場|面授|實體|面對面)/iu
const harmless = /\bnot (?:only|just)\b|\bno (?:problem|issue|trouble|extra|additional|charge|cost)\b|不[只僅限論]|[沒没]有?問題|不錯/giu
const negative = /\b(?:not|never|no|cannot|unable|impossible|unavailable|without)\b|n['’]t\b|不|[沒没]|無法|无法/iu
/** Each clause is judged alone, and a "no" may stand before or after what it turns down: 沒辦法寄到國外, "shipping abroad is not possible". */
function offers(text: string, method: RegExp, bare: RegExp | undefined, otherwise: RegExp) {
  const clauses = text.split(/[,，.;。；!?！？\n]+|\bbut\b|但是?|不過/iu).map(clause => clause.replace(harmless, ''))
  if (otherwise.test(text) || clauses.some(clause => negative.test(clause) && (method.test(clause) || bare?.test(clause)))) return false
  return clauses.some(clause => method.test(clause)) || undefined
}

/** An explicit refusal takes precedence, and a mention alone does not authorize a delivery method. */
export const saysAbroad = (text: string) => offers(text, shipping, undefined, localOnly)
export const saysOnline = (text: string) => offers(text, lessonsOnline, new RegExp(distance, 'iu'), inPersonOnly)

/** Pre-fill a charger from an explicit label. Multiple values leave that part open. */
export function chargerIn(input: string): { plug?: string | null; range?: readonly [number, number] } {
  const text = input.normalize('NFKC')
  const letters = String.raw`((?:type\s*)?[a-n](?:\s*型?\s*(?:,|/|&|\band\b|\bor\b|、|和|或|與|跟)\s*(?:type\s*)?[a-n](?![a-z]))*)`
  const plugs = [
    new RegExp(String.raw`\b(?=type)${letters}(?=\s*[- ]?plugs?\b)`, 'giu'),
    new RegExp(String.raw`\bplugs?\s*(?:[:：]\s*(?:type\s*)?|(?=type))${letters}(?![a-z])`, 'giu'),
    new RegExp(String.raw`(?<![a-z])${letters}\s*型?(?:插頭|插腳)`, 'giu'),
    new RegExp(String.raw`(?:插頭|插腳)\s*(?:是|為|[:：])?\s*${letters}(?![a-z])`, 'giu'),
  ].flatMap(pattern => [...text.matchAll(pattern)].map(hit => hit[1]))
  const types = [...new Set(plugs.flatMap(list => [...list.replace(/type|and|or/giu, ' ').matchAll(/[a-n]/giu)].map(hit => hit[0].toUpperCase())))]
  const voltages = text.matchAll(/(?<!\d)(\d{2,3})(?:(?:\s*V)?\s*(?:[-–—~～]|to\b|至|到)\s*(\d{2,3}))?\s*(?:volts?\b|v\b|伏(?:特)?)/giu)
  const ranges = new Map<string, readonly [number, number]>()
  for (const hit of voltages) {
    const [, low, high = low] = hit
    const label = text.slice(Math.max(0, hit.index - 40), hit.index)
    const input = /(?:\b(?:accepts?|input(?: voltage)?|rated (?:for|at)|takes?|runs? on)|額定(?:輸入)?|輸入(?:電壓)?|接受|適用)\s*:?\s*$/iu.test(label)
    const declined = /(?:\b(?:not|never|can't|cannot|doesn't|don't)\b|不(?:能|支援|接受|適用)|無法)[^,.;，。；]{0,30}$/iu.test(label)
    const mains = /(?:\b(?:mains|wall|site|outlet|socket)(?: voltage| supply)?\b|市電|插座|牆上電源)\s*(?:is|是|為|:)?\s*$/iu.test(label)
    if (declined || mains || (!hit[2] && !input) || Number(low) < 1 || Number(low) > Number(high)) continue
    ranges.set(`${low}-${high}`, [Number(low), Number(high)])
  }
  return { plug: types.length > 1 ? null : types[0], range: ranges.size === 1 ? ranges.values().next().value : undefined }
}
