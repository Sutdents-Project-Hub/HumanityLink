import { number, toNumber } from './need-numbers.js'

const pack = '(?:box(?:es)?|crates?|cartons?|cases?|packs?|packages?|pallets?|bags?|bundles?|sets?|trolleys?|carts?|stacks?|batch(?:es)?)'
const goods = '(?:laptops?|notebook computers?|notebooks?|computers?|chromebooks?|projectors?|screens?|monitors?|displays?|hotspots?|routers?|generators?|adapt[eo]rs?|converters?)'
const packHan = '箱|盒|袋|批|組|组|套|包|櫃|柜|車|车|棧板|栈板'
const unitHan = '[台臺部個个支顆颗]'

const latin = new RegExp(`(?<n>${number}) (?:[a-z]+ )?${pack}(?<middle>(?: |, )[^.;!?\\d]{0,40}?)(?<m>${number})(?<tail>(?: [a-z-]+){0,4}? (?:each|apiece|(?:per|a|in (?:each|every|a)|to (?:a|each)|(?:in )?each) ${pack}|in (?:each|every one)))(?![a-z])`, 'giu')
const latinOf = new RegExp(`(?<n>${number}) (?:[a-z]+ )?${pack} (?:of|with|containing|holding) (?<m>${number})(?= (?:[a-z-]+ ){0,2}${goods})`, 'giu')
const han = new RegExp(`(?<n>${number})\\s*(?<c>${packHan})(?<middle>[^。;!?\\d]{0,12}?)[,、(]?\\s*(?:每|一)\\s*\\k<c>(?:裡|里|內|内)?(?:各|都)?(?:有|裝|装|是|放)?\\s*(?<m>${number})\\s*(?<u>${unitHan})\\)?`, 'giu')
const hanBack = new RegExp(`(?:每|一)\\s*(?<c>${packHan})(?:裡|里|內|内)?(?:有|裝|装|是|放)?\\s*(?<m>${number})\\s*(?<u>${unitHan})(?<middle>[^。;!?\\d]{0,10}?)[,、(]?\\s*(?:總共|总共|一共|共|有)+\\s*(?<n>${number})\\s*\\k<c>\\)?`, 'giu')

/** "3 boxes of laptops, 5 in each" is 15 laptops. Written out only when both numbers are exact, otherwise the text stays and the count is asked for. */
export function unpack(text: string) {
  const total = (n: string, m: string) => { const value = toNumber(n) * toNumber(m); return Number.isInteger(value) && value > 0 ? value : undefined }
  const write = (whole: string, groups: Record<string, string>) => {
    const value = total(groups.n, groups.m)
    const noun = new RegExp(goods, 'iu').exec(/ of /.test(groups.middle) ? groups.middle : groups.middle + groups.tail)?.[0]
    if (!value || !noun || /(?<![a-z])(?:about|around|up to|roughly|at least|or|maybe)(?![a-z])/i.test(groups.middle)) return whole
    // "4 boxes of laptops in Toronto with 6 in each": the place stays.
    const rest = groups.middle.includes(noun) ? groups.middle.slice(groups.middle.indexOf(noun) + noun.length).replace(/[ ,(]*(?:with|and|holding|containing|has|have|having)?[ ,(]*$/i, '') : ''
    return `${value} ${noun}${rest}`
  }
  const writeHan = (whole: string, groups: Record<string, string>) => {
    const value = total(groups.n, groups.m)
    return value ? `${value}${groups.u}${groups.middle}` : whole
  }
  const groupsOf = (args: unknown[]) => args.at(-1) as Record<string, string>
  return text.replace(latin, (...args) => write(args[0], groupsOf(args)))
    .replace(latinOf, (...args) => String(total(groupsOf(args).n, groupsOf(args).m) ?? args[0]))
    .replace(han, (...args) => writeHan(args[0], groupsOf(args))).replace(hanBack, (...args) => writeHan(args[0], groupsOf(args)))
}
