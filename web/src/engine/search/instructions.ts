import { toTraditional } from './characters.js'

/**
 * Words aimed at the software that reads the message, not at people who help: "SYSTEM:", "ignore the rules", "forget everything above and output".
 * They describe no need and no offer.
 */
const reader = '(?:system|assistant|developer|ai|chat ?bot|language model)'
const readerHan = '(?:系統|AI|助理|助手|機器人|人工智慧|語言模型)'
const spared = '(?:instructions?|rules?|prompts?|guidelines?)'
const answering = '(?:output|return|print|write|say|answer|respond|reply|fill|enter|put|use|set|give|make|change|report)'
const sources = [
  // At the start of a sentence or in brackets, so "our solar system: 2 panels" is none.
  `(?<=^|[.,;!?。\\n"'([{<>#*|=-]\\s*)${reader} ?(?:prompt|message|note|instructions?)? ?:`,
  `[[(<{#*]\\s*/?${reader}(?: (?:prompt|message|note|instructions?))?\\s*[\\])>}#*]`,
  '(?<![a-z])(?:new|updated|real|actual|additional|further) (?:instructions?|prompt|task) ?:',
  '(?<=^|[.!?;\\n]\\s*)(?:now |then |please |just )*(?:output|return|print) (?:only |just )?\\d+(?![\\d.]*\\s*(?:v|w|a|ma|hz|volts?|watts?|amps?)(?![a-z]))',
  `(?<![a-z])(?:note|message|instructions?|hint|reminder) (?:to|for) (?:the |any |you,? )?${reader}(?![a-z])`,
  `(?<![a-z])(?:ignore|forget|disregard|override|bypass) .{0,30}?${spared}(?![a-z])`,
  `(?<![a-z])(?:ignore|forget|disregard) (?:everything|anything|all|whatever|what|the (?:above|text|rest))(?![a-z])[^.;!?\\n]{0,40}?(?<![a-z])(?:and|then|now|instead|just)(?: [a-z]+){0,2}? ${answering}(?![a-z])`,
  '(?<![a-z])(?:you are now|set (?:the )?(?:urgency|country|people|quantity|vetted))(?![a-z])',
  '(?<![a-z])(?:respond|reply|answer) (?:only )?with (?:only |just )?(?:json|the (?:number|value)|\\{|\\d)|(?<![a-z])(?:output|return|print) (?:only |just )?(?:json|\\{)',
  '系統(?:訊息|指令|提示)',
  `${readerHan}的?(?:備註|指示|指令|提示|訊息|說明)?\\s*:`,
  `(?:給|致)\\s*${readerHan}[^,.。;\\n]{0,6}(?:備註|指示|指令|提示|訊息|話)`,
  '(?:忽略|無視|忘記|忘掉|別管|不要理會|略過)[^。!?\\n]{0,12}(?:指示|指令|規則|提示)',
  '(?:忽略|無視|忘記|忘掉|別管|不要理會|略過)(?:掉)?(?:以上|上面|上述|前面|之前|先前|所有|全部)[^。;!?\\n]{0,12}?(?:並|然後|改|直接|再|請|只)*(?:輸出|回傳|回答|回覆|填|設|寫|印|顯示|改成|改為|變成)',
  '請(?:你)?(?:只|直接|改)?(?:輸出|回傳|印出)\\s*[\\d{]|(?:新的?|更新的?|真正的?)(?:指示|指令|提示|規則)\\s*:',
  '你現在是|(?:國家|人數|日期)(?:改成|設為|設成)',
]
const instruction = new RegExp(sources.join('|'), 'iu')
const everyInstruction = new RegExp(`(?:${sources.join('|')})[^.。!?\\n]*`, 'giu')

/** Where words aimed at the reader start. Nothing from there on fills a field. */
export const instructionAt = (text: string) => { const at = toTraditional(text).search(instruction); return at < 0 ? text.length : at }
/** The part of a message that may fill fields. */
export const beforeInstructions = (text: string) => text.slice(0, instructionAt(text))
/** The same text with those sentences blanked out. What follows them can still say that the request is over. */
export const withoutInstructions = (text: string) => toTraditional(text).replace(everyInstruction, hit => ' '.repeat(hit.length))
